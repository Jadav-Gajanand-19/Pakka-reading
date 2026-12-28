import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, Loader2 } from 'lucide-react';
import {
  IconAcceptSeal,
  IconBuddySync,
  IconRejectGate,
  IconTrustSeal,
  IconUploadLcd,
} from './icons/PakkaIcons';
import type { BuddyCheckResponse, BuddySample, DeviceType, MonitorRecord } from '../types';
import { api } from '../lib/api';
import { TiltCard } from './TiltCard';
import { generateDeviceLcdSvg } from '../lib/deviceSvg';

const BUDDY_MODALITIES: Array<{
  type: DeviceType;
  short: string;
  label: string;
  unit: string;
  tolerance: number;
  isPair: boolean;
  defaultRef: [number, number];
  defaultField: [number, number];
}> = [
  { type: 'bp_monitor', short: 'BP', label: 'BP Monitor', unit: 'mmHg', tolerance: 5, isPair: true, defaultRef: [122, 78], defaultField: [138, 88] },
  { type: 'glucometer', short: 'GLU', label: 'Glucometer', unit: 'mg/dL', tolerance: 15, isPair: false, defaultRef: [100, 0], defaultField: [118, 0] },
  { type: 'hemoglobin_meter', short: 'HB', label: 'Hb Meter', unit: 'g/dL', tolerance: 0.8, isPair: false, defaultRef: [12.5, 0], defaultField: [13.1, 0] },
  { type: 'pulse_oximeter', short: 'SPO2', label: 'Oximeter', unit: '%', tolerance: 2, isPair: true, defaultRef: [98, 72], defaultField: [95, 74] },
  { type: 'weighing_scale', short: 'SCALE', label: 'Scale', unit: 'kg', tolerance: 0.5, isPair: false, defaultRef: [65.0, 0], defaultField: [65.8, 0] },
];

interface BuddyCheckViewProps {
  monitors: MonitorRecord[];
  buddyPair: { reference: BuddySample; field: BuddySample } | null;
  initialModality?: DeviceType;
  onModalityChange?: (m: DeviceType) => void;
  onBuddyCheckComplete: () => void;
}

export const BuddyCheckView: React.FC<BuddyCheckViewProps> = ({
  monitors,
  buddyPair,
  initialModality = 'bp_monitor',
  onModalityChange,
  onBuddyCheckComplete,
}) => {
  const refUploadInput = useRef<HTMLInputElement | null>(null);
  const fieldUploadInput = useRef<HTMLInputElement | null>(null);
  const refBlobRef = useRef<string | null>(null);
  const fieldBlobRef = useRef<string | null>(null);

  const [modality, setModality] = useState<DeviceType>(initialModality);
  const activeMod = useMemo(
    () => BUDDY_MODALITIES.find((m) => m.type === modality) ?? BUDDY_MODALITIES[0],
    [modality],
  );

  const bpMonitors = useMemo(
    () => monitors.filter((m) => m.device_type === modality),
    [monitors, modality],
  );

  const [refMonitorId, setRefMonitorId] = useState<string>('MON-01');
  const [fieldMonitorId, setFieldMonitorId] = useState<string>('MON-07');
  const [refMonitorLabel, setRefMonitorLabel] = useState<string>('');
  const [fieldMonitorLabel, setFieldMonitorLabel] = useState<string>('');

  const [refSbp, setRefSbp] = useState<string>('122');
  const [refDbp, setRefDbp] = useState<string>('78');
  const [fieldSbp, setFieldSbp] = useState<string>('138');
  const [fieldDbp, setFieldDbp] = useState<string>('88');

  const [refPreview, setRefPreview] = useState<string | null>(null);
  const [fieldPreview, setFieldPreview] = useState<string | null>(null);
  const [refHash, setRefHash] = useState<string>('');
  const [fieldHash, setFieldHash] = useState<string>('');

  const [running, setRunning] = useState(false);
  const [uploadingSide, setUploadingSide] = useState<'ref' | 'field' | null>(null);
  const [result, setResult] = useState<BuddyCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sync defaults cleanly when switching medical modality
  useEffect(() => {
    const refCandidate = bpMonitors.find((m) => m.is_reference) ?? bpMonitors[0];
    const fieldCandidate =
      bpMonitors.find((m) => m.id !== refCandidate?.id && m.status !== 'trusted') ??
      bpMonitors.find((m) => m.id !== refCandidate?.id) ??
      bpMonitors[0];
    if (refCandidate) setRefMonitorId(refCandidate.id);
    if (fieldCandidate) setFieldMonitorId(fieldCandidate.id);
    setRefSbp(String(activeMod.defaultRef[0]));
    setRefDbp(String(activeMod.defaultRef[1]));
    setFieldSbp(String(activeMod.defaultField[0]));
    setFieldDbp(String(activeMod.defaultField[1]));
    setResult(null);
    setError(null);
    if (modality !== 'bp_monitor') {
      setRefPreview(
        generateDeviceLcdSvg({
          deviceType: modality,
          deviceId: refCandidate?.id ?? activeMod.short,
          primary: activeMod.defaultRef[0],
          secondary: activeMod.defaultRef[1],
          unit: activeMod.unit,
          accent: '#059669',
          roleLabel: 'REFERENCE',
        }),
      );
      setFieldPreview(
        generateDeviceLcdSvg({
          deviceType: modality,
          deviceId: fieldCandidate?.id ?? activeMod.short,
          primary: activeMod.defaultField[0],
          secondary: activeMod.defaultField[1],
          unit: activeMod.unit,
          accent: '#d97706',
          roleLabel: 'FIELD',
        }),
      );
    } else if (buddyPair) {
      setRefPreview(buddyPair.reference.svg_data_url);
      setFieldPreview(buddyPair.field.svg_data_url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modality]);

  // Keep non-BP LCD previews live as values/device IDs change
  useEffect(() => {
    if (modality === 'bp_monitor') return;
    setRefPreview(
      generateDeviceLcdSvg({
        deviceType: modality,
        deviceId: refMonitorId || activeMod.short,
        primary: refSbp || '--',
        secondary: refDbp || 0,
        unit: activeMod.unit,
        accent: '#059669',
        roleLabel: 'REFERENCE',
      }),
    );
  }, [modality, refMonitorId, refSbp, refDbp, activeMod]);

  useEffect(() => {
    if (modality === 'bp_monitor') return;
    setFieldPreview(
      generateDeviceLcdSvg({
        deviceType: modality,
        deviceId: fieldMonitorId || activeMod.short,
        primary: fieldSbp || '--',
        secondary: fieldDbp || 0,
        unit: activeMod.unit,
        accent: '#d97706',
        roleLabel: 'FIELD',
      }),
    );
  }, [modality, fieldMonitorId, fieldSbp, fieldDbp, activeMod]);

  useEffect(() => {
    const m = bpMonitors.find((mon) => mon.id === refMonitorId);
    if (m) setRefMonitorLabel(m.label);
  }, [refMonitorId, bpMonitors]);

  useEffect(() => {
    const m = bpMonitors.find((mon) => mon.id === fieldMonitorId);
    if (m) setFieldMonitorLabel(m.label);
  }, [fieldMonitorId, bpMonitors]);

  // Cleanup any created Blob URLs on unmount
  useEffect(() => {
    return () => {
      if (refBlobRef.current) URL.revokeObjectURL(refBlobRef.current);
      if (fieldBlobRef.current) URL.revokeObjectURL(fieldBlobRef.current);
    };
  }, []);

  useEffect(() => {
    // Guard: never overwrite non-BP values when buddyPair prop refreshes
    if (buddyPair && modality === 'bp_monitor') {
      setRefSbp(String(buddyPair.reference.sbp));
      setRefDbp(String(buddyPair.reference.dbp));
      setRefPreview(buddyPair.reference.svg_data_url);
      setFieldSbp(String(buddyPair.field.sbp));
      setFieldDbp(String(buddyPair.field.dbp));
      setFieldPreview(buddyPair.field.svg_data_url);
    }
  }, [buddyPair, modality]);

  const liveDeltaSbp = Number(((Number(fieldSbp) || 0) - (Number(refSbp) || 0)).toFixed(2));
  const liveDeltaDbp = activeMod.isPair ? Number(((Number(fieldDbp) || 0) - (Number(refDbp) || 0)).toFixed(2)) : 0;
  const livePass =
    Math.abs(liveDeltaSbp) <= activeMod.tolerance &&
    (!activeMod.isPair || Math.abs(liveDeltaDbp) <= activeMod.tolerance);
  // Scale tolerance bar dynamically to ±4× modality tolerance
  const barRange = activeMod.tolerance * 4;
  const clampedMarker = Math.max(-barRange, Math.min(barRange, liveDeltaSbp));
  const markerPct = ((clampedMarker + barRange) / (2 * barRange)) * 100;

  const handleUpload = async (side: 'ref' | 'field', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSide(side);
    setError(null);
    const localUrl = URL.createObjectURL(file);
    if (side === 'ref') {
      if (refBlobRef.current) URL.revokeObjectURL(refBlobRef.current);
      refBlobRef.current = localUrl;
      setRefPreview(localUrl);
    } else {
      if (fieldBlobRef.current) URL.revokeObjectURL(fieldBlobRef.current);
      fieldBlobRef.current = localUrl;
      setFieldPreview(localUrl);
    }

    try {
      const data = await api.extractVision({ file });
      if (side === 'ref') {
        if (data.sbp != null) setRefSbp(String(data.sbp));
        if (data.dbp != null) setRefDbp(String(data.dbp));
        setRefHash(data.image_hash ?? '');
      } else {
        if (data.sbp != null) setFieldSbp(String(data.sbp));
        if (data.dbp != null) setFieldDbp(String(data.dbp));
        setFieldHash(data.image_hash ?? '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract reading from photo.');
    } finally {
      setUploadingSide(null);
      e.target.value = '';
    }
  };

  const handleRunBuddyCheck = async () => {
    const rSbp = Number(refSbp);
    const rDbp = activeMod.isPair ? Number(refDbp) : 0;
    const fSbp = Number(fieldSbp);
    const fDbp = activeMod.isPair ? Number(fieldDbp) : 0;

    if (Number.isNaN(rSbp) || rSbp <= 0 || Number.isNaN(fSbp) || fSbp <= 0) {
      setError(`Please enter valid ${activeMod.label} values for both devices.`);
      return;
    }

    setError(null);
    setRunning(true);
    try {
      const res = await api.runBuddyCheck({
        reference_monitor_id: refMonitorId,
        field_monitor_id: fieldMonitorId,
        reference_sbp: rSbp,
        reference_dbp: rDbp,
        field_sbp: fSbp,
        field_dbp: fDbp,
        reference_monitor_label: refMonitorLabel.trim() || undefined,
        field_monitor_label: fieldMonitorLabel.trim() || undefined,
        reference_image_hash: refHash || undefined,
        field_image_hash: fieldHash || undefined,
      });
      setResult(res);
      onBuddyCheckComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Buddy Check request failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* Modality Switcher for Multi-Device Buddy Check */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {BUDDY_MODALITIES.map((m) => {
          const active = modality === m.type;
          return (
            <button
              key={m.type}
              type="button"
              onClick={() => {
                setModality(m.type);
                onModalityChange?.(m.type);
              }}
              className={`shrink-0 cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold transition-all ${
                active
                  ? 'border-cyan-500 bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-glow'
                  : 'border-white/60 bg-white/45 text-slate-700 backdrop-blur-md hover:border-cyan-300 hover:bg-white/75'
              }`}
            >
              <span className="bp-lcd-font mr-1.5">{m.short}</span>
              <span className={active ? 'text-cyan-100' : 'text-slate-500'}>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Header */}
      <div className="glass-dark relative overflow-hidden rounded-3xl p-6 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 animate-aurora rounded-full bg-cyan-400/20 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-0.5 text-[11px] font-bold text-cyan-200">
              <IconBuddySync className="h-3.5 w-3.5" />
              ISO 81060-2 FIELD DRIFT CHECK (±5 mmHg)
            </div>
            <h2 className="text-2xl font-black tracking-tight">Live Buddy Check Bridge</h2>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-300">
              Compare a Field Monitor against a Trusted Reference Monitor on the same arm. Deviations beyond ±5 mmHg update the device&apos;s Bayesian reliability prior immediately.
            </p>
          </div>
          <div
            className={`bp-lcd-font rounded-2xl px-4 py-2.5 text-center shadow-lg ${
              livePass ? 'bg-emerald-600' : 'bg-rose-600'
            }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-widest text-white/80">
              Live Δ Preview
            </div>
            <div className="text-xl font-black text-white">
              {liveDeltaSbp >= 0 ? '+' : ''}
              {liveDeltaSbp}
              {activeMod.isPair ? ` / ${liveDeltaDbp >= 0 ? '+' : ''}${liveDeltaDbp}` : ''}{' '}
              {activeMod.unit}
            </div>
          </div>
        </div>

        {/* Live ISO Tolerance Scale Bar */}
        <div className="relative mt-5 rounded-2xl border border-white/10 bg-white/5 p-3.5">
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/15">
            {/* Green ±5 mmHg safe band centered at 50% (width = 10/40 = 25%) */}
            <div
              className="absolute inset-y-0 left-[37.5%] w-[25%] bg-emerald-400/75"
              aria-hidden="true"
            />
            {/* Animated Delta Pin */}
            <motion.div
              animate={{ left: `${markerPct}%` }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              className="absolute top-1/2 h-5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-md ring-2 ring-slate-900"
            />
          </div>
          <div className="mt-2 flex justify-between text-[10px] font-bold text-slate-300">
            <span>−{barRange} {activeMod.unit}</span>
            <span className="text-emerald-300">Pass Zone (±{activeMod.tolerance} {activeMod.unit})</span>
            <span>+{barRange} {activeMod.unit}</span>
          </div>
        </div>
      </div>

      {/* Side-by-Side Monitor Comparison */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Reference Monitor */}
        <TiltCard maxTilt={3.5} className="glass-panel rounded-3xl border border-emerald-200/70 p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800 ring-1 ring-inset ring-emerald-200">
              <IconTrustSeal className="h-4 w-4" />
              Trusted Reference
            </span>
            <input
              ref={refUploadInput}
              type="file"
              accept="image/*"
              onChange={(e) => handleUpload('ref', e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => refUploadInput.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-emerald-50"
            >
              {uploadingSide === 'ref' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <IconUploadLcd className="h-3.5 w-3.5" />
              )}
              Photo
            </button>
          </div>

          <select
            value={refMonitorId}
            onChange={(e) => setRefMonitorId(e.target.value)}
            className="mb-2.5 w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
          >
            {bpMonitors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} — {m.label} ({Math.round(m.prior_reliable * 100)}%)
              </option>
            ))}
          </select>

          <div className="mb-3">
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-emerald-800/80">
              Device Name (Saved on Update)
            </label>
            <input
              type="text"
              value={refMonitorLabel}
              onChange={(e) => setRefMonitorLabel(e.target.value)}
              placeholder="e.g., PHC Room 1 Omron"
              className="w-full rounded-xl border border-emerald-200/80 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {refPreview && (
            <div className="mb-3 overflow-hidden rounded-2xl border border-emerald-100 bg-slate-100">
              <img src={refPreview} alt="Reference monitor LCD" className="aspect-[16/10] w-full object-contain" />
            </div>
          )}

          <div className={`grid gap-3 ${activeMod.isPair ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div>
              <label className="text-[11px] font-bold uppercase text-slate-500">
                {activeMod.type === 'bp_monitor'
                  ? 'SBP (mmHg)'
                  : activeMod.type === 'pulse_oximeter'
                    ? 'SpO₂ (%)'
                    : `${activeMod.label} (${activeMod.unit})`}
              </label>
              <input
                type="number"
                step="any"
                value={refSbp}
                onChange={(e) => setRefSbp(e.target.value)}
                className="bp-lcd-font mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-2xl font-extrabold text-emerald-900 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            {activeMod.isPair && (
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-500">
                  {activeMod.type === 'pulse_oximeter' ? 'Pulse (bpm)' : 'DBP (mmHg)'}
                </label>
                <input
                  type="number"
                  step="any"
                  value={refDbp}
                  onChange={(e) => setRefDbp(e.target.value)}
                  className="bp-lcd-font mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-2xl font-extrabold text-emerald-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            )}
          </div>
        </TiltCard>

        {/* Field Monitor */}
        <TiltCard maxTilt={3.5} className="glass-panel rounded-3xl border border-amber-200/70 p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-800 ring-1 ring-inset ring-amber-200">
              <IconBuddySync className="h-4 w-4" />
              Field Monitor Under Test
            </span>
            <input
              ref={fieldUploadInput}
              type="file"
              accept="image/*"
              onChange={(e) => handleUpload('field', e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fieldUploadInput.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-amber-50"
            >
              {uploadingSide === 'field' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <IconUploadLcd className="h-3.5 w-3.5" />
              )}
              Photo
            </button>
          </div>

          <select
            value={fieldMonitorId}
            onChange={(e) => setFieldMonitorId(e.target.value)}
            className="mb-2.5 w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
          >
            {bpMonitors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} — {m.label} ({Math.round(m.prior_reliable * 100)}%)
              </option>
            ))}
          </select>

          <div className="mb-3">
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-amber-800/80">
              Device Name (Saved on Update)
            </label>
            <input
              type="text"
              value={fieldMonitorLabel}
              onChange={(e) => setFieldMonitorLabel(e.target.value)}
              placeholder="e.g., Ward B Field BP Unit"
              className="w-full rounded-xl border border-amber-200/80 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
            />
          </div>

          {fieldPreview && (
            <div className="mb-3 overflow-hidden rounded-2xl border border-amber-100 bg-slate-100">
              <img src={fieldPreview} alt="Field monitor LCD" className="aspect-[16/10] w-full object-contain" />
            </div>
          )}

          <div className={`grid gap-3 ${activeMod.isPair ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div>
              <label className="text-[11px] font-bold uppercase text-slate-500">
                {activeMod.type === 'bp_monitor'
                  ? 'SBP (mmHg)'
                  : activeMod.type === 'pulse_oximeter'
                    ? 'SpO₂ (%)'
                    : `${activeMod.label} (${activeMod.unit})`}
              </label>
              <input
                type="number"
                step="any"
                value={fieldSbp}
                onChange={(e) => setFieldSbp(e.target.value)}
                className="bp-lcd-font mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-2xl font-extrabold text-slate-900 focus:border-amber-500 focus:outline-none"
              />
            </div>
            {activeMod.isPair && (
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-500">
                  {activeMod.type === 'pulse_oximeter' ? 'Pulse (bpm)' : 'DBP (mmHg)'}
                </label>
                <input
                  type="number"
                  step="any"
                  value={fieldDbp}
                  onChange={(e) => setFieldDbp(e.target.value)}
                  className="bp-lcd-font mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-2xl font-extrabold text-slate-900 focus:border-amber-500 focus:outline-none"
                />
              </div>
            )}
          </div>
        </TiltCard>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col items-center gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={handleRunBuddyCheck}
          disabled={running}
          className="btn-primary-gradient inline-flex cursor-pointer items-center gap-2 rounded-2xl px-8 py-3.5 text-sm font-extrabold text-white disabled:opacity-60"
        >
          {running ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <IconBuddySync className="h-4 w-4" />
          )}
          Run Buddy Check & Update Bayesian Prior
        </motion.button>
        <p className="text-[11px] font-medium text-slate-500">
          Sequential Bayesian update — new paired readings refine the prior; identical repeat clicks won&apos;t double-count.
        </p>
      </div>

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className={`glass-panel-strong rounded-3xl border-2 p-6 ${
            result.decision_state === 'calibrated' || result.passed
              ? 'border-emerald-300 shadow-glow-emerald'
              : result.decision_state === 'inconclusive'
                ? 'border-amber-300 shadow-glow-amber'
                : 'border-rose-300 shadow-glow-red'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-md ${
                  result.decision_state === 'calibrated' || result.passed
                    ? 'bg-emerald-600'
                    : result.decision_state === 'inconclusive'
                      ? 'bg-amber-500'
                      : 'bg-rose-600'
                }`}
              >
                {result.decision_state === 'calibrated' || result.passed ? (
                  <IconAcceptSeal className="h-7 w-7" />
                ) : result.decision_state === 'inconclusive' ? (
                  <AlertTriangle className="h-6 w-6" />
                ) : (
                  <IconRejectGate className="h-7 w-7" />
                )}
              </div>
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Bayesian + Fuzzy ISO 81060-2 ({result.field_monitor_id} vs {result.reference_monitor_id})
                </div>
                <div
                  className={`text-2xl font-black ${
                    result.decision_state === 'calibrated' || result.passed
                      ? 'text-emerald-800'
                      : result.decision_state === 'inconclusive'
                        ? 'text-amber-800'
                        : 'text-rose-800'
                  }`}
                >
                  {result.decision_state === 'calibrated' || result.passed
                    ? 'CALIBRATED — High Confidence'
                    : result.decision_state === 'inconclusive'
                      ? 'INCONCLUSIVE — Take 2nd Pair'
                      : 'DRIFTED — Quarantine for Service'}
                </div>
              </div>
            </div>
            <div className="bp-lcd-font flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">
              <span>{(result.old_prior_reliable * 100).toFixed(0)}%</span>
              <ArrowRight className="h-4 w-4 text-cyan-300" />
              <span
                className={
                  result.decision_state === 'calibrated' || result.passed
                    ? 'text-emerald-300'
                    : result.decision_state === 'inconclusive'
                      ? 'text-amber-300'
                      : 'text-rose-300'
                }
              >
                {(result.new_prior_reliable * 100).toFixed(0)}%
              </span>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-700">{result.explanation}</p>

          {/* Uncertainty-Aware Bayesian + Fuzzy Diagnostics */}
          {result.fuzzy && (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-cyan-900/10 bg-white/80 p-4">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-600">
                  <span>Probability Within ISO ±5 mmHg</span>
                  <span className="bp-lcd-font text-sm text-slate-900">
                    {Math.round((result.prob_within_iso_combined ?? 0) * 100)}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/75">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.round((result.prob_within_iso_combined ?? 0) * 100)}%` }}
                    transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                    className={`h-full rounded-full ${
                      (result.prob_within_iso_combined ?? 0) >= 0.62
                        ? 'bg-emerald-500'
                        : (result.prob_within_iso_combined ?? 0) >= 0.28
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                  />
                </div>
                <div className="bp-lcd-font mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-600">
                  <span>
                    Bias SBP: {(result.posterior_bias_sbp ?? 0) >= 0 ? '+' : ''}
                    {(result.posterior_bias_sbp ?? 0).toFixed(1)} ± {(result.posterior_sigma_sbp ?? 0).toFixed(1)}
                  </span>
                  <span>
                    DBP: {(result.posterior_bias_dbp ?? 0) >= 0 ? '+' : ''}
                    {(result.posterior_bias_dbp ?? 0).toFixed(1)} ± {(result.posterior_sigma_dbp ?? 0).toFixed(1)}
                  </span>
                  <span className="text-cyan-800">
                    Pair σ_comb: ±{(result.combined_uncertainty_sbp ?? 0).toFixed(1)} mmHg
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-cyan-900/10 bg-white/80 p-4">
                <div className="mb-2.5 text-xs font-bold text-slate-600">
                  Fuzzy Drift Membership (Boundary Vagueness)
                </div>
                <div className="space-y-2">
                  {[
                    { label: 'Calibrated', value: result.fuzzy.calibrated, color: 'bg-emerald-500' },
                    { label: 'Borderline', value: result.fuzzy.borderline, color: 'bg-amber-500' },
                    { label: 'Drifted', value: result.fuzzy.drifted, color: 'bg-rose-500' },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2.5 text-xs">
                      <span className="w-16 font-semibold text-slate-600">{item.label}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/75">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.round(item.value * 100)}%` }}
                          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                          className={`h-full rounded-full ${item.color}`}
                        />
                      </div>
                      <span className="bp-lcd-font w-10 text-right font-bold text-slate-800">
                        {item.value.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </motion.div>
  );
};
