import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Edit3,
  Loader2,
  X,
} from 'lucide-react';
import {
  IconAcceptSeal,
  IconBatteryWarn,
  IconCameraScan,
  IconDuplicateLens,
  IconGlareSun,
  IconIrregularPulse,
  IconTrustSeal,
  IconUploadLcd,
} from './icons/PakkaIcons';
import type {
  ChecklistState,
  DeviceFlags,
  Lang,
  MonitorRecord,
  SampleScenario,
  VerifyReadingResponse,
  VisionExtraction,
} from '../types';
import { api } from '../lib/api';
import { UI_TEXT } from '../lib/i18n';
import { DecisionResultCard } from './DecisionResultCard';
import { Monitor3DScene, type Monitor3DTone } from './Monitor3DScene';
import { LiveEcgLine } from './LiveEcgLine';
import { AnimatedNumber } from './AnimatedNumber';
import { LiveCameraModal } from './LiveCameraModal';
import { MultiDevicePanel } from './MultiDevicePanel';
import type { DeviceSpec, DeviceType, MultiDeviceSample } from '../types';

interface CheckReadingViewProps {
  monitors: MonitorRecord[];
  scenarios: SampleScenario[];
  lang: Lang;
  initialModality?: DeviceType;
  initialMonitorId?: string;
  initialChecklist?: ChecklistState;
  initialWorkerContext?: string;
  onStateChange?: (patch: {
    activeModality?: DeviceType;
    selectedMonitorId?: string;
    checklist?: ChecklistState;
    workerContext?: string;
  }) => void;
  onReadingVerified: () => void;
}

const EMPTY_FLAGS: DeviceFlags = {
  low_battery: false,
  irregular_heartbeat: false,
  cuff_error: null,
  glare_score: 0,
  blur_score: 0,
  motion_error: false,
};

function tagDotClass(tag: string) {
  const lower = tag.toLowerCase();
  if (lower.includes('accept')) return 'bg-emerald-500';
  if (lower.includes('switch')) return 'bg-rose-500';
  if (lower.includes('urgent')) return 'bg-red-600';
  if (lower.includes('reject')) return 'bg-slate-600';
  return 'bg-amber-500';
}

export const CheckReadingView: React.FC<CheckReadingViewProps> = ({
  monitors,
  scenarios,
  lang,
  initialModality = 'bp_monitor',
  initialMonitorId = 'MON-01',
  initialChecklist,
  initialWorkerContext = '',
  onStateChange,
  onReadingVerified,
}) => {
  const t = UI_TEXT[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const extractReqIdRef = useRef(0);
  const [cameraOpen, setCameraOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, []);

  // v2 Multi-Device Adapter State
  const [activeModality, setActiveModality] = useState<DeviceType>(initialModality);
  const [deviceSpecs, setDeviceSpecs] = useState<DeviceSpec[]>([]);
  const [multiSamples, setMultiSamples] = useState<Record<string, MultiDeviceSample[]>>({});

  useEffect(() => {
    Promise.all([
      fetch('/api/device-specs').then((r) => (r.ok ? r.json() : [])),
      fetch('/api/devices/samples').then((r) => (r.ok ? r.json() : {})),
    ])
      .then(([specs, smp]) => {
        setDeviceSpecs(specs);
        setMultiSamples(smp);
      })
      .catch(() => {});
  }, []);

  const bpMonitors = useMemo(
    () => monitors.filter((m) => m.device_type === 'bp_monitor'),
    [monitors],
  );

  const [selectedMonitorId, setSelectedMonitorId] = useState<string>(initialMonitorId);
  const [checklist, setChecklist] = useState<ChecklistState>(
    initialChecklist ?? {
      rested_5_min: true,
      supported_back_arm: true,
      bare_upper_arm: true,
    },
  );
  const [workerContext, setWorkerContext] = useState<string>(initialWorkerContext);

  useEffect(() => {
    onStateChange?.({
      activeModality,
      selectedMonitorId,
      checklist,
      workerContext,
    });
  }, [activeModality, selectedMonitorId, checklist, workerContext, onStateChange]);

  const [repeatState, setRepeatState] = useState<{
    repeatOfId: string;
    priorSbp: number;
    priorDbp: number;
  } | null>(null);

  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extraction, setExtraction] = useState<VisionExtraction | null>(null);
  const [editing, setEditing] = useState(false);
  const [editSbp, setEditSbp] = useState<string>('');
  const [editDbp, setEditDbp] = useState<string>('');
  const [editPulse, setEditPulse] = useState<string>('');

  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<VerifyReadingResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const effectiveMonitorId = useMemo(() => {
    if (bpMonitors.some((m) => m.id === selectedMonitorId)) return selectedMonitorId;
    return bpMonitors[0]?.id ?? 'MON-01';
  }, [bpMonitors, selectedMonitorId]);

  const activeMonitor = useMemo(
    () => bpMonitors.find((m) => m.id === effectiveMonitorId) ?? null,
    [bpMonitors, effectiveMonitorId],
  );

  const monitor3DTone: Monitor3DTone = useMemo(() => {
    if (result) {
      if (result.verified_urgent || result.next_step === 'Switch' || result.next_step === 'Reject') {
        return 'red';
      }
      if (result.next_step === 'Repeat') return 'amber';
      return 'emerald';
    }
    if (activeMonitor?.status === 'drifted' || activeMonitor?.status === 'overdue') return 'red';
    if (activeMonitor?.status === 'watch') return 'amber';
    if (activeMonitor?.status === 'trusted') return 'emerald';
    return 'cyan';
  }, [result, activeMonitor]);

  const monitor3DLabel = useMemo(() => {
    if (result) return result.verified_urgent ? 'URGENT' : result.next_step;
    if (extracting) return 'SCANNING';
    return activeMonitor?.status ?? 'READY';
  }, [result, extracting, activeMonitor]);

  const displaySbp = result ? result.sbp : editSbp ? Number(editSbp) : null;
  const displayDbp = result ? result.dbp : editDbp ? Number(editDbp) : null;
  const displayPulse = result ? result.pulse : editPulse ? Number(editPulse) : null;
  const displayReliability = result
    ? result.bayesian.posterior_reliable
    : activeMonitor?.prior_reliable ?? 0.9;

  // Live preview of checklist sigma penalty
  const estSigmaPenalty =
    (checklist.rested_5_min ? 0 : 7.5) +
    (checklist.supported_back_arm ? 0 : 6.5) +
    (checklist.bare_upper_arm ? 0 : 8.5);

  const applyExtraction = (data: VisionExtraction) => {
    setExtraction(data);
    setEditSbp(data.sbp != null ? String(data.sbp) : '');
    setEditDbp(data.dbp != null ? String(data.dbp) : '');
    setEditPulse(data.pulse != null ? String(data.pulse) : '');
    setEditing(false);
  };

  const handleSelectSample = async (scenario: SampleScenario) => {
    setError(null);
    setResult(null);
    setSelectedSampleId(scenario.id);
    setPreviewUrl(scenario.svg_data_url);
    if (!repeatState && scenario.default_monitor_id) {
      setSelectedMonitorId(scenario.default_monitor_id);
    }
    setChecklist(scenario.checklist);
    if (scenario.worker_context) {
      setWorkerContext(scenario.worker_context);
    }

    const reqId = ++extractReqIdRef.current;
    setExtracting(true);
    try {
      const data = await api.extractVision({ sampleId: scenario.id });
      if (reqId !== extractReqIdRef.current) return; // stale response guard
      applyExtraction(data);
    } catch (err) {
      if (reqId !== extractReqIdRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to extract reading from sample.');
    } finally {
      if (reqId === extractReqIdRef.current) setExtracting(false);
    }
  };

  const processImageFile = async (file: File) => {
    setError(null);
    setResult(null);
    setSelectedSampleId(null);

    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    const localUrl = URL.createObjectURL(file);
    blobUrlRef.current = localUrl;
    setPreviewUrl(localUrl);
    const reqId = ++extractReqIdRef.current;
    setExtracting(true);
    try {
      const data = await api.extractVision({ file });
      if (reqId !== extractReqIdRef.current) return; // stale response guard
      applyExtraction(data);
    } catch (err) {
      if (reqId !== extractReqIdRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to extract reading from image.');
    } finally {
      if (reqId === extractReqIdRef.current) setExtracting(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processImageFile(file);
    e.target.value = '';
  };

  const handleConfirmVerify = async () => {
    if (!extraction) return;
    const sbpVal = Number(editSbp);
    const dbpVal = Number(editDbp);
    const pulseVal = editPulse.trim() ? Number(editPulse) : null;

    if (
      !extraction.flags.cuff_error &&
      (Number.isNaN(sbpVal) || sbpVal <= 0 || Number.isNaN(dbpVal) || dbpVal <= 0)
    ) {
      setError('Please enter valid SBP and DBP values before verifying.');
      return;
    }

    setError(null);
    setVerifying(true);
    try {
      const response = await api.verifyReading({
        monitor_id: effectiveMonitorId,
        sbp: Number.isNaN(sbpVal) ? 0 : sbpVal,
        dbp: Number.isNaN(dbpVal) ? 0 : dbpVal,
        pulse: pulseVal != null && !Number.isNaN(pulseVal) ? pulseVal : null,
        checklist,
        flags: extraction.flags ?? EMPTY_FLAGS,
        worker_context: workerContext.trim(),
        image_hash: extraction.image_hash ?? '',
        is_duplicate_photo: Boolean(extraction.is_duplicate_photo),
        repeat_of_reading_id: repeatState?.repeatOfId ?? null,
        prior_sbp: repeatState?.priorSbp ?? null,
        prior_dbp: repeatState?.priorDbp ?? null,
        language: lang,
      });
      setResult(response);
      onReadingVerified();
      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification request failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleLogRepeat = (prev: VerifyReadingResponse) => {
    setRepeatState({
      repeatOfId: prev.reading_id,
      priorSbp: prev.sbp,
      priorDbp: prev.dbp,
    });
    setChecklist({
      rested_5_min: true,
      supported_back_arm: true,
      bare_upper_arm: true,
    });
    setResult(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchToMon01 = (prev: VerifyReadingResponse) => {
    setSelectedMonitorId('MON-01');
    setRepeatState({
      repeatOfId: prev.reading_id,
      priorSbp: prev.sbp,
      priorDbp: prev.dbp,
    });
    setChecklist({
      rested_5_min: true,
      supported_back_arm: true,
      bare_upper_arm: true,
    });
    setResult(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartNew = () => {
    setRepeatState(null);
    setExtraction(null);
    setPreviewUrl(null);
    setSelectedSampleId(null);
    setResult(null);
    setError(null);
    setWorkerContext('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const checklistItems: { key: keyof ChecklistState; label: string; penalty: string }[] = [
    { key: 'rested_5_min', label: t.rest5, penalty: '+7.5σ' },
    { key: 'supported_back_arm', label: t.backArm, penalty: '+6.5σ' },
    { key: 'bare_upper_arm', label: t.bareArm, penalty: '+8.5σ' },
  ];

  // Radial gauge math for sticky telemetry bar
  const ringRadius = 18;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.max(0, Math.min(1, displayReliability)));
  const ringColor =
    monitor3DTone === 'emerald'
      ? '#10b981'
      : monitor3DTone === 'amber'
        ? '#f59e0b'
        : monitor3DTone === 'red'
          ? '#ef4444'
          : '#22d3ee';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* v2 Multi-Device Modality Switcher Bar */}
      {deviceSpecs.length > 0 && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {deviceSpecs.map((sp) => {
            const active = activeModality === sp.device_type;
            return (
              <button
                key={sp.device_type}
                type="button"
                onClick={() => setActiveModality(sp.device_type)}
                className={`relative shrink-0 cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold transition-all ${
                  active
                    ? 'border-cyan-500 bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-glow'
                    : 'border-white/60 bg-white/45 text-slate-700 backdrop-blur-md hover:border-cyan-300 hover:bg-white/75'
                }`}
              >
                <span className="bp-lcd-font mr-1.5">{sp.short_code}</span>
                <span className={active ? 'text-cyan-100' : 'text-slate-500'}>{sp.display_name}</span>
              </button>
            );
          })}
        </div>
      )}

      {activeModality !== 'bp_monitor' && deviceSpecs.find((s) => s.device_type === activeModality) ? (
        <MultiDevicePanel
          spec={deviceSpecs.find((s) => s.device_type === activeModality)!}
          monitors={monitors}
          samples={multiSamples[activeModality] ?? []}
          lang={lang}
        />
      ) : (
        <>
      {/* Active Repeat Chain Alert */}
      {repeatState && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-sm text-amber-950 shadow-glow-amber"
        >
          <div>
            <span className="font-extrabold">Repeat verification active:</span> Prior reading was{' '}
            <span className="bp-lcd-font font-bold">
              {repeatState.priorSbp} / {repeatState.priorDbp} mmHg
            </span>
            . Select or capture the repeat reading and tap{' '}
            <span className="font-bold">{t.confirmVerify}</span>.
          </div>
          <button
            type="button"
            onClick={() => setRepeatState(null)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-inset ring-amber-300 hover:bg-amber-100"
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </button>
        </motion.div>
      )}

      {/* UNIFIED SPLIT-PANE DIAGNOSTIC COCKPIT */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* LEFT STAGE: Sticky Interactive 3D Monitor & Live Telemetry */}
        <aside className="lg:sticky lg:top-[116px] lg:col-span-5">
          <div className="glass-dark relative overflow-hidden rounded-[28px] p-5 text-white">
            {/* Subtle glowing ambient orbs */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 animate-aurora rounded-full bg-cyan-400/22 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 -right-12 h-56 w-56 animate-aurora-slow rounded-full bg-emerald-400/20 blur-3xl"
            />

            {/* Top Viewport HUD */}
            <div className="relative flex items-center justify-between">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wide text-cyan-100 backdrop-blur-md">
                <span className="relative flex h-2 w-2">
                  <span
                    className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
                    style={{ backgroundColor: ringColor }}
                  />
                  <span
                    className="relative inline-flex h-2 w-2 rounded-full"
                    style={{ backgroundColor: ringColor }}
                  />
                </span>
                LIVE 3D TELEMETRY
              </div>
              <span
                className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-white shadow-sm"
                style={{ backgroundColor: ringColor }}
              >
                {monitor3DLabel}
              </span>
            </div>

            {/* Interactive Three.js 3D Monitor */}
            <div className="relative my-1.5">
              <Monitor3DScene
                monitorId={effectiveMonitorId}
                sbp={displaySbp}
                dbp={displayDbp}
                pulse={displayPulse}
                reliability={displayReliability}
                tone={monitor3DTone}
                statusLabel={monitor3DLabel}
                className="h-[250px] w-full sm:h-[285px]"
              />
              <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-slate-950/60 px-3 py-0.5 text-[10px] font-semibold tracking-wide text-cyan-200/90 backdrop-blur-sm">
                Drag to inspect 3D device
              </div>
            </div>

            {/* Live Scrolling ECG Heartbeat Waveform */}
            <div className="relative mb-2 rounded-xl border border-white/10 bg-slate-950/40 px-2.5 py-1">
              <div className="flex items-center justify-between px-1 text-[9px] font-bold uppercase tracking-widest text-slate-300/80">
                <span>Live ECG Trace</span>
                <span className="bp-lcd-font text-cyan-200">
                  {displayPulse ? `${displayPulse} BPM` : '72 BPM SIM'}
                </span>
              </div>
              <LiveEcgLine pulse={displayPulse} color={ringColor} />
            </div>

            {/* Compact Telemetry Footer Strip */}
            <div className="relative grid grid-cols-3 gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <svg width="44" height="44" viewBox="0 0 44 44" className="shrink-0 -rotate-90">
                  <circle
                    cx="22"
                    cy="22"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="22"
                    cy="22"
                    r={ringRadius}
                    fill="none"
                    stroke={ringColor}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    style={{ transition: 'stroke-dashoffset 500ms cubic-bezier(0.22,1,0.36,1), stroke 300ms ease' }}
                  />
                </svg>
                <div>
                  <div className="bp-lcd-font text-sm font-extrabold text-white">
                    <AnimatedNumber value={Math.round(displayReliability * 100)} suffix="%" />
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                    Trust
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-center border-l border-white/10 pl-3">
                <div className="bp-lcd-font text-sm font-extrabold text-white">
                  {effectiveMonitorId}
                </div>
                <div className="truncate text-[10px] font-semibold text-slate-300" title={activeMonitor?.label}>
                  {activeMonitor?.label || `Δ ${activeMonitor ? `${activeMonitor.last_buddy_delta_sbp >= 0 ? '+' : ''}${activeMonitor.last_buddy_delta_sbp}` : '0'} mmHg`}
                </div>
              </div>

              <div className="flex flex-col justify-center border-l border-white/10 pl-3">
                <div className="bp-lcd-font text-sm font-extrabold text-cyan-200">
                  {estSigmaPenalty === 0 ? '±0σ' : `+${estSigmaPenalty.toFixed(1)}σ`}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                  Noise Added
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* RIGHT STAGE: High-Craft Control Deck */}
        <div className="space-y-4 lg:col-span-7">
          {/* Device + Technique Bento Card */}
          <div className="glass-panel rounded-[26px] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-600">
                Device & Technique
              </h2>
              <span className="text-[11px] font-semibold text-cyan-800">
                Tap to see 3D trust ring update live
              </span>
            </div>

            {/* Compact Stickered Monitor Pills */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {bpMonitors.map((mon) => {
                const selected = mon.id === effectiveMonitorId;
                const drifted = mon.status === 'drifted' || mon.status === 'overdue';
                return (
                  <motion.button
                    key={mon.id}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setSelectedMonitorId(mon.id)}
                    className={`cursor-pointer rounded-2xl border p-3 text-left transition-all ${
                      selected
                        ? drifted
                          ? 'border-rose-500 bg-rose-50/90 shadow-glow-red'
                          : 'border-cyan-500 bg-cyan-50/90 shadow-glow'
                        : 'border-slate-200/80 bg-white/80 hover:border-cyan-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="bp-lcd-font text-xs font-extrabold text-slate-900">
                        {mon.id}
                      </span>
                      {mon.is_reference && (
                        <IconTrustSeal className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                    </div>
                    <div
                      className={`bp-lcd-font mt-1 text-lg font-black leading-none ${
                        mon.prior_reliable >= 0.75
                          ? 'text-emerald-700'
                          : mon.prior_reliable >= 0.5
                            ? 'text-amber-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {Math.round(mon.prior_reliable * 100)}%
                    </div>
                    <div className="truncate text-[11px] font-bold text-slate-800" title={mon.label}>
                      {mon.label}
                    </div>
                    <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {mon.status}
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* 3-Tap Guided Measurement Checklist */}
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {checklistItems.map((item) => {
                const checked = checklist[item.key];
                return (
                  <motion.button
                    key={item.key}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() =>
                      setChecklist((prev) => ({
                        ...prev,
                        [item.key]: !prev[item.key],
                      }))
                    }
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition-all ${
                      checked
                        ? 'border-emerald-300 bg-emerald-50/85 text-emerald-950'
                        : 'border-amber-300/80 bg-amber-50/75 text-amber-950'
                    }`}
                  >
                    <span className="leading-tight">{item.label}</span>
                    {checked ? (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : (
                      <span className="bp-lcd-font shrink-0 rounded-md bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                        {item.penalty}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* Optional Context Input */}
            <div className="mt-3">
              <input
                id="worker-context"
                type="text"
                value={workerContext}
                onChange={(e) => setWorkerContext(e.target.value)}
                placeholder={t.contextPlaceholder}
                aria-label={t.contextLabel}
                className="w-full rounded-xl border border-cyan-900/15 bg-white/85 px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
              />
            </div>
          </div>

          {/* Minimalist Capture Card + Collapsible Demo Chips */}
          <div className="glass-panel rounded-[26px] p-5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-700">
                  Capture Reading
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Scan your BP monitor LCD screen directly
                </p>
              </div>
              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setCameraOpen(true)}
                  className="btn-primary-gradient inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
                >
                  <IconCameraScan className="h-4 w-4" />
                  {t.takePhoto}
                </motion.button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-900/15 bg-white/90 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition-all hover:border-cyan-300 hover:bg-cyan-50/70"
                >
                  <IconUploadLcd className="h-4 w-4" />
                  {t.uploadPhoto}
                </button>
              </div>
            </div>

            {/* Minimalist single-row demo preset pills */}
            <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-cyan-900/10 pt-3.5">
              <span className="mr-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Try sample:
              </span>
              {scenarios.map((scenario) => {
                const active = selectedSampleId === scenario.id;
                return (
                  <motion.button
                    key={scenario.id}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleSelectSample(scenario)}
                    title={scenario.subtitle}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all ${
                      active
                        ? 'border-cyan-500 bg-cyan-50 text-cyan-950 shadow-sm'
                        : 'border-slate-200/90 bg-white/75 text-slate-600 hover:border-cyan-300 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${tagDotClass(scenario.tag)}`} />
                    <span>{scenario.title}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {extracting && (
            <div className="glass-panel relative overflow-hidden rounded-[26px] p-7">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-16 animate-scan bg-gradient-to-b from-transparent via-cyan-400/25 to-transparent" />
              <div className="flex items-center justify-center gap-3 text-sm font-bold text-cyan-900">
                <Loader2 className="h-5 w-5 animate-spin text-cyan-600" />
                Scanning LCD digits & device warning icons…
              </div>
            </div>
          )}

          {/* Extracted Confirmation Card */}
          {!extracting && extraction && (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="glass-panel-strong overflow-hidden rounded-[26px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-900/10 bg-cyan-50/60 px-5 py-3">
                <div className="flex items-center gap-2">
                  <IconAcceptSeal className="h-4 w-4 text-cyan-700" />
                  <span className="text-xs font-extrabold uppercase tracking-widest text-slate-700">
                    Confirm Extracted Reading
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-cyan-900 ring-1 ring-inset ring-cyan-200">
                    {extraction.source === 'live_gemini'
                      ? 'Gemini Vision'
                      : extraction.source === 'simulated_demo'
                        ? 'Sample Vision'
                        : 'Manual'}{' '}
                    · {Math.round(extraction.confidence * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditing((prev) => !prev)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-900/15 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-cyan-50"
                  >
                    <Edit3 className="h-3 w-3" />
                    {editing ? t.doneEditing : t.editValues}
                  </button>
                </div>
              </div>

              <div className="grid gap-4 p-5 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  {previewUrl && (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
                      <img
                        src={previewUrl}
                        alt="BP Monitor LCD preview"
                        className="aspect-[4/3] w-full object-contain"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-col justify-between gap-3 sm:col-span-8">
                  {editing ? (
                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold uppercase text-slate-500">SBP</label>
                        <input
                          type="number"
                          value={editSbp}
                          onChange={(e) => setEditSbp(e.target.value)}
                          className="bp-lcd-font mt-1 w-full rounded-xl border border-cyan-300 bg-white px-3 py-2 text-xl font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-slate-500">DBP</label>
                        <input
                          type="number"
                          value={editDbp}
                          onChange={(e) => setEditDbp(e.target.value)}
                          className="bp-lcd-font mt-1 w-full rounded-xl border border-cyan-300 bg-white px-3 py-2 text-xl font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-slate-500">Pulse</label>
                        <input
                          type="number"
                          value={editPulse}
                          onChange={(e) => setEditPulse(e.target.value)}
                          className="bp-lcd-font mt-1 w-full rounded-xl border border-cyan-300 bg-white px-3 py-2 text-xl font-bold"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-baseline gap-5">
                      <div className="bp-lcd-font text-4xl font-black tracking-tight text-slate-900">
                        {extraction.flags.cuff_error ? (
                          <span className="text-rose-700">{extraction.flags.cuff_error}</span>
                        ) : (
                          <>
                            {editSbp || '--'} <span className="font-sans font-normal text-slate-300">/</span>{' '}
                            {editDbp || '--'}{' '}
                            <span className="font-sans text-sm font-semibold text-slate-500">
                              mmHg
                            </span>
                          </>
                        )}
                      </div>
                      {editPulse && !extraction.flags.cuff_error && (
                        <div className="bp-lcd-font text-xl font-bold text-slate-600">
                          {editPulse} <span className="font-sans text-xs font-medium text-slate-400">bpm</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {extraction.flags.low_battery && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                        <IconBatteryWarn className="h-3.5 w-3.5" /> Low Battery
                      </span>
                    )}
                    {extraction.flags.irregular_heartbeat && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800 ring-1 ring-inset ring-rose-200">
                        <IconIrregularPulse className="h-3.5 w-3.5" /> Irregular HR
                      </span>
                    )}
                    {extraction.flags.glare_score >= 0.4 && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                        <IconGlareSun className="h-3.5 w-3.5" /> Glare {Math.round(extraction.flags.glare_score * 100)}%
                      </span>
                    )}
                    {extraction.flags.cuff_error && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-900 ring-1 ring-inset ring-rose-300">
                        <AlertTriangle className="h-3.5 w-3.5" /> Cuff Error {extraction.flags.cuff_error}
                      </span>
                    )}
                    {extraction.is_duplicate_photo && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800 ring-1 ring-inset ring-rose-200">
                        <IconDuplicateLens className="h-3.5 w-3.5" /> Duplicate Hash
                      </span>
                    )}
                    {!extraction.flags.low_battery &&
                      !extraction.flags.irregular_heartbeat &&
                      extraction.flags.glare_score < 0.4 &&
                      !extraction.flags.cuff_error &&
                      !extraction.is_duplicate_photo && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-inset ring-emerald-200">
                          <IconAcceptSeal className="h-3.5 w-3.5" /> Clean LCD capture
                        </span>
                      )}
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleConfirmVerify}
                    disabled={verifying}
                    className="btn-primary-gradient inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold text-white disabled:opacity-60 sm:w-fit"
                  >
                    {verifying ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <IconTrustSeal className="h-4 w-4" />
                    )}
                    {t.confirmVerify} ({effectiveMonitorId})
                  </motion.button>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* FULL-WIDTH DECISION VERDICT + GAUSSIAN BAYESIAN CURVE */}
      {result && (
        <div ref={resultRef} className="scroll-mt-28">
          <DecisionResultCard
            result={result}
            lang={lang}
            onLogRepeat={handleLogRepeat}
            onSwitchToMon01={handleSwitchToMon01}
            onStartNew={handleStartNew}
          />
        </div>
      )}

      {/* Live WebRTC Camera Scanner Modal */}
      <LiveCameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={processImageFile}
        onFallbackUpload={() => fileInputRef.current?.click()}
      />
        </>
      )}
    </motion.div>
  );
};
