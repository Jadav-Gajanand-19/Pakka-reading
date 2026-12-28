import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Loader2, RefreshCw } from 'lucide-react';
import {
  IconAcceptSeal,
  IconRejectGate,
  IconRepeatCycle,
  IconSwitchDevice,
  IconTrustSeal,
  IconUrgentBeacon,
} from './icons/PakkaIcons';
import type {
  DeviceSpec,
  Lang,
  MonitorRecord,
  MultiDeviceSample,
  MultiDeviceVerifyResponse,
} from '../types';
import { Device3DModel, type Device3DTone } from './Device3DModel';

interface MultiDevicePanelProps {
  spec: DeviceSpec;
  monitors: MonitorRecord[];
  samples: MultiDeviceSample[];
  lang: Lang;
}

export const MultiDevicePanel: React.FC<MultiDevicePanelProps> = ({
  spec,
  monitors,
  samples,
  lang,
}) => {
  const devices = useMemo(
    () => monitors.filter((m) => m.device_type === spec.device_type),
    [monitors, spec.device_type],
  );

  const [selectedMonitorId, setSelectedMonitorId] = useState<string>('');
  const [primaryValue, setPrimaryValue] = useState<string>('');
  const [secondaryValue, setSecondaryValue] = useState<string>('');
  const [selectedUnit, setSelectedUnit] = useState<string>(spec.unit);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [flags, setFlags] = useState<Record<string, unknown>>({});
  const [priorValue, setPriorValue] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<MultiDeviceVerifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedMonitorId(devices[0]?.id ?? '');
    setSelectedUnit(spec.unit);
    setPrimaryValue(samples[0] ? String(samples[0].primary_value) : '');
    setSecondaryValue(samples[0]?.secondary_value != null ? String(samples[0].secondary_value) : '');
    const initCheck: Record<string, boolean> = {};
    spec.checklist_items.forEach((c) => {
      initCheck[c.key] = true;
    });
    setChecklist(initCheck);
    setFlags({});
    setPriorValue(null);
    setResult(null);
    setError(null);
  }, [spec.device_type, spec.unit, spec.checklist_items, devices, samples]);

  const activeDevice = devices.find((d) => d.id === selectedMonitorId) ?? devices[0];

  const handleApplySample = (sample: MultiDeviceSample) => {
    setSelectedMonitorId(sample.monitor_id);
    setPrimaryValue(String(sample.primary_value));
    setSecondaryValue(sample.secondary_value != null ? String(sample.secondary_value) : '');
    setSelectedUnit(sample.unit);
    setChecklist(sample.checklist_states);
    setFlags(sample.flags || {});
    setResult(null);
    setError(null);
  };

  const handleVerify = async (repeatFrom?: number) => {
    if (!activeDevice) return;
    const val = Number(primaryValue);
    if (Number.isNaN(val)) {
      setError(`Please enter a valid ${spec.primary_label} value.`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/devices/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_type: spec.device_type,
          monitor_id: activeDevice.id,
          primary_value: val,
          secondary_value: secondaryValue.trim() ? Number(secondaryValue) : null,
          unit: selectedUnit,
          checklist_states: checklist,
          flags,
          prior_value: repeatFrom ?? priorValue,
          language: lang,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data: MultiDeviceVerifyResponse = await res.json();
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const unitOptions = [spec.unit, ...spec.alt_units];
  const device3DTone: Device3DTone = result
    ? result.verified_urgent || result.next_step === 'Switch' || result.next_step === 'Reject'
      ? 'red'
      : result.next_step === 'Repeat'
        ? 'amber'
        : 'emerald'
    : activeDevice?.status === 'drifted' || activeDevice?.status === 'overdue'
      ? 'red'
      : activeDevice?.status === 'watch'
        ? 'amber'
        : 'cyan';

  return (
    <motion.div
      key={spec.device_type}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-4"
    >
      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* Left Sticky 3D Device Stage */}
        <aside className="lg:sticky lg:top-[116px] lg:col-span-5">
          <div className="glass-dark relative overflow-hidden rounded-[28px] p-5 text-white">
            <div className="flex items-center justify-between">
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-cyan-200">
                3D {spec.display_name}
              </span>
              <span className="bp-lcd-font rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                {result ? (result.verified_urgent ? 'URGENT' : result.next_step) : activeDevice?.status ?? 'READY'}
              </span>
            </div>
            <Device3DModel
              deviceType={spec.device_type}
              deviceId={activeDevice?.id ?? spec.short_code}
              primaryText={primaryValue || '--'}
              unit={selectedUnit}
              reliability={result ? result.posterior_reliable : activeDevice?.prior_reliable ?? 0.9}
              tone={device3DTone}
              statusLabel={result ? (result.verified_urgent ? 'URGENT' : result.next_step) : activeDevice?.status ?? 'READY'}
              className="my-2 h-[240px] w-full sm:h-[260px]"
            />
            <div className="text-center text-[10px] font-semibold text-cyan-200/80">
              Drag to inspect 3D {spec.display_name.toLowerCase()}
            </div>
          </div>
        </aside>

        {/* Right Controls */}
        <div className="glass-panel rounded-[26px] p-5 sm:p-6 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {spec.display_name} Verification Adapter
            </h2>
            <p className="text-xs text-slate-500">
              Tolerance ±{spec.buddy_tolerance} {spec.unit} · Shared Bayesian trust engine
            </p>
          </div>
          <span className="rounded-full bg-cyan-50 px-3 py-1 text-[11px] font-bold text-cyan-800 ring-1 ring-inset ring-cyan-200">
            v2 DeviceSpec · {spec.short_code}
          </span>
        </div>

        {/* Device selector */}
        <div className="mb-4 flex flex-wrap gap-2">
          {devices.map((d) => {
            const active = d.id === activeDevice?.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedMonitorId(d.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                  active
                    ? 'border-cyan-500 bg-cyan-50 text-cyan-950 shadow-glow'
                    : 'border-slate-200 bg-white/80 text-slate-700 hover:border-cyan-300'
                }`}
              >
                <span className="bp-lcd-font">{d.id}</span>
                <span className="text-[11px] font-medium text-slate-500">{d.label}</span>
                <span
                  className={`bp-lcd-font rounded-md px-1.5 py-0.5 text-[10px] ${
                    d.prior_reliable >= 0.75
                      ? 'bg-emerald-100 text-emerald-800'
                      : d.prior_reliable >= 0.5
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {Math.round(d.prior_reliable * 100)}%
                </span>
              </button>
            );
          })}
        </div>

        {/* Value inputs + Unit toggle */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
              {spec.primary_label}
            </label>
            <input
              type="number"
              step="any"
              value={primaryValue}
              onChange={(e) => setPrimaryValue(e.target.value)}
              className="bp-lcd-font w-full rounded-xl border border-cyan-900/15 bg-white px-3.5 py-2.5 text-xl font-extrabold text-slate-900 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          {spec.secondary_label && (
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                {spec.secondary_label}
              </label>
              <input
                type="number"
                step="any"
                value={secondaryValue}
                onChange={(e) => setSecondaryValue(e.target.value)}
                className="bp-lcd-font w-full rounded-xl border border-cyan-900/15 bg-white px-3.5 py-2.5 text-xl font-extrabold text-slate-900 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
              Unit
            </label>
            <div className="flex h-[46px] items-center gap-1 rounded-xl border border-cyan-900/15 bg-white/80 p-1">
              {unitOptions.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setSelectedUnit(u)}
                  className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-bold transition-colors ${
                    selectedUnit === u
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3-tap checklist */}
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {spec.checklist_items.map((item) => {
            const checked = Boolean(checklist[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setChecklist((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition-all ${
                  checked
                    ? 'border-emerald-300 bg-emerald-50/85 text-emerald-950'
                    : 'border-amber-300 bg-amber-50/80 text-amber-950'
                }`}
              >
                <span className="leading-tight">{item.label}</span>
                {checked ? (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Check className="h-3 w-3" />
                  </span>
                ) : (
                  <span className="bp-lcd-font text-[10px] font-extrabold text-amber-800">
                    +{item.sigma_penalty}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Minimalist sample chips */}
        {samples.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-cyan-900/10 pt-3.5">
            <span className="mr-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Try sample:
            </span>
            {samples.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleApplySample(s)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1 text-[11px] font-semibold text-slate-700 hover:border-cyan-400 hover:bg-white"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    s.tag === 'Accept'
                      ? 'bg-emerald-500'
                      : s.tag === 'Switch'
                        ? 'bg-rose-500'
                        : s.tag === 'Urgent'
                          ? 'bg-red-600'
                          : s.tag === 'Reject'
                            ? 'bg-slate-600'
                            : 'bg-amber-500'
                  }`}
                />
                {s.title}
              </button>
            ))}
          </div>
        )}

        {error && <p className="mt-3 text-xs font-semibold text-rose-700">{error}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => handleVerify()}
            disabled={loading}
            className="btn-primary-gradient inline-flex cursor-pointer items-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold text-white disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <IconTrustSeal className="h-4 w-4" />}
            Verify {spec.short_code} Reading
          </motion.button>
        </div>
        </div>
      </div>

      {/* Verdict card */}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className={`glass-panel-strong rounded-3xl border-2 p-5 ${
            result.verified_urgent
              ? 'border-red-600 bg-red-50/90 shadow-glow-red'
              : result.next_step === 'Accept'
                ? 'border-emerald-300 shadow-glow-emerald'
                : result.next_step === 'Repeat'
                  ? 'border-amber-300 shadow-glow-amber'
                  : 'border-rose-300 shadow-glow-red'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl text-white ${
                  result.verified_urgent
                    ? 'bg-red-600'
                    : result.next_step === 'Accept'
                      ? 'bg-emerald-600'
                      : result.next_step === 'Repeat'
                        ? 'bg-amber-500'
                        : result.next_step === 'Switch'
                          ? 'bg-rose-600'
                          : 'bg-red-700'
                }`}
              >
                {result.verified_urgent ? (
                  <IconUrgentBeacon className="h-6 w-6" />
                ) : result.next_step === 'Accept' ? (
                  <IconAcceptSeal className="h-6 w-6" />
                ) : result.next_step === 'Repeat' ? (
                  <IconRepeatCycle className="h-6 w-6" />
                ) : result.next_step === 'Switch' ? (
                  <IconSwitchDevice className="h-6 w-6" />
                ) : (
                  <IconRejectGate className="h-6 w-6" />
                )}
              </div>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
                  {result.verified_urgent ? 'VERIFIED URGENT' : `NEXT STEP · ${result.nearest_cutoff}`}
                </div>
                <div className="text-xl font-black text-slate-900">{result.headline}</div>
              </div>
            </div>
            <div className="bp-lcd-font rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white">
              {Math.round(result.prior_reliable * 100)}% → {Math.round(result.posterior_reliable * 100)}%
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-700">{result.explanation}</p>
          {result.next_step === 'Repeat' && (
            <button
              type="button"
              onClick={() => {
                setPriorValue(result.primary_value);
                handleVerify(result.primary_value);
              }}
              className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Confirm Repeat ({result.primary_value} {result.unit})
            </button>
          )}
        </motion.div>
      )}
    </motion.div>
  );
};
