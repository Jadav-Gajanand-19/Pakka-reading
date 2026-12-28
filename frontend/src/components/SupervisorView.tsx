import React from 'react';
import { motion } from 'framer-motion';
import { Building2, Wrench } from 'lucide-react';
import {
  IconAcceptSeal,
  IconSubCentreChart,
  IconTrustSeal,
  IconUrgentBeacon,
} from './icons/PakkaIcons';
import type { DashboardSummary, ReadingRecord } from '../types';
import { TiltCard } from './TiltCard';
import { AnimatedNumber } from './AnimatedNumber';

interface SupervisorViewProps {
  dashboard: DashboardSummary | null;
  readings: ReadingRecord[];
}

function statusPill(status: string) {
  switch (status) {
    case 'trusted':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
    case 'watch':
      return 'bg-amber-50 text-amber-700 ring-amber-200';
    case 'drifted':
    case 'overdue':
      return 'bg-rose-50 text-rose-700 ring-rose-200';
    default:
      return 'bg-slate-50 text-slate-700 ring-slate-200';
  }
}

function stepPill(step: ReadingRecord['next_step']) {
  switch (step) {
    case 'Accept':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
    case 'Repeat':
      return 'bg-amber-50 text-amber-700 ring-amber-200';
    case 'Switch':
    case 'Reject':
      return 'bg-rose-50 text-rose-700 ring-rose-200';
  }
}

function formatDeviceType(dt: string) {
  if (dt === 'bp_monitor') return 'BP Monitor';
  if (dt === 'glucometer') return 'Glucometer';
  if (dt === 'hemoglobin_meter') return 'Hb Meter';
  if (dt === 'pulse_oximeter') return 'Pulse Oximeter';
  if (dt === 'weighing_scale') return 'Weighing Scale';
  return dt;
}

export const SupervisorView: React.FC<SupervisorViewProps> = ({ dashboard, readings }) => {
  if (!dashboard) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center text-sm font-medium text-slate-500">
        Loading supervisor dashboard…
      </div>
    );
  }

  const { kpis, sub_centre_summary, fleet_devices, monitors_needing_check } = dashboard;
  const dueIds = new Set(monitors_needing_check.map((m) => m.id));
  const fleetPct = Math.round(kpis.fleet_reliability * 100);
  const ringR = 28;
  const ringC = 2 * Math.PI * ringR;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* Non-Punitive Framing Banner */}
      <div className="glass-panel flex items-start gap-3 rounded-2xl border border-cyan-200/80 px-5 py-3.5 text-sm text-cyan-950">
        <IconTrustSeal className="mt-0.5 h-5 w-5 shrink-0 text-cyan-700" />
        <div>
          <span className="font-extrabold">Device- & sub-centre-first analytics:</span> Aggregated at the equipment level to trigger timely calibration & maintenance—never used punitively against health workers.
        </div>
      </div>

      {/* Bento KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TiltCard maxTilt={5} className="glass-dark rounded-3xl p-5 text-white">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-300">
                Fleet Reliability
              </div>
              <div className="bp-lcd-font mt-1 text-4xl font-black text-white">
                <AnimatedNumber value={fleetPct} suffix="%" />
              </div>
              <div className="mt-1 text-xs text-slate-300">{kpis.total_monitors} devices</div>
            </div>
            <svg width="68" height="68" viewBox="0 0 68 68" className="-rotate-90">
              <circle cx="34" cy="34" r={ringR} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="6" />
              <motion.circle
                cx="34"
                cy="34"
                r={ringR}
                fill="none"
                stroke="#34d399"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringC}
                initial={{ strokeDashoffset: ringC }}
                animate={{ strokeDashoffset: ringC * (1 - kpis.fleet_reliability) }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
          </div>
        </TiltCard>

        <TiltCard maxTilt={5} className="glass-panel rounded-3xl p-5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-slate-500">
            Readings Verified
            <IconSubCentreChart className="h-4 w-4 text-cyan-700" />
          </div>
          <div className="bp-lcd-font mt-2 text-4xl font-black text-slate-900">
            <AnimatedNumber value={kpis.readings_verified} />
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500">Logged & trust-scored</div>
        </TiltCard>

        <TiltCard maxTilt={5} className="glass-panel rounded-3xl border border-amber-200/70 p-5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-amber-700">
            Due for Check
            <Wrench className="h-4 w-4 text-amber-600" />
          </div>
          <div className="bp-lcd-font mt-2 text-4xl font-black text-amber-700">
            <AnimatedNumber value={kpis.monitors_due_for_check} />
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500">Needs Buddy Check</div>
        </TiltCard>

        <TiltCard maxTilt={5} className="glass-panel rounded-3xl border border-rose-200/70 p-5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-rose-700">
            Urgent Escalations
            <IconUrgentBeacon className="h-4 w-4 text-rose-600" />
          </div>
          <div className="bp-lcd-font mt-2 text-4xl font-black text-rose-700">
            <AnimatedNumber value={kpis.urgent_escalations} />
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500">Verified urgent referrals</div>
        </TiltCard>
      </div>

      {/* Sub-Centre Breakdown */}
      <div className="grid gap-4 md:grid-cols-3">
        {sub_centre_summary.map((sc) => {
          const pct = Math.round(sc.avg_reliability * 100);
          return (
            <div key={sc.sub_centre} className="glass-panel rounded-3xl p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Building2 className="h-4 w-4 text-cyan-700" />
                  {sc.sub_centre}
                </div>
                <span className="bp-lcd-font text-lg font-black text-cyan-800">{pct}%</span>
              </div>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  className={`h-full rounded-full ${
                    pct >= 75 ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : pct >= 55 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                />
              </div>
              <div className="mt-3 flex justify-between text-xs font-semibold text-slate-500">
                <span>{sc.monitor_count} devices</span>
                <span className={sc.due_for_check > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                  {sc.due_for_check} due for check
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Multi-Device Fleet Table */}
      <div className="glass-panel overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b border-cyan-900/10 bg-white/60 px-5 py-4">
          <h3 className="text-sm font-extrabold text-slate-900">Multi-Device Fleet Reliability</h3>
          <span className="rounded-full bg-cyan-50 px-3 py-0.5 text-[11px] font-bold text-cyan-800 ring-1 ring-inset ring-cyan-200">
            BP · Glucometer · Hb
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Device</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Sub-centre</th>
                <th className="px-5 py-3">Prior</th>
                <th className="px-5 py-3">Last Check</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fleet_devices.map((dev) => {
                const isDue = dueIds.has(dev.id);
                return (
                  <tr
                    key={dev.id}
                    className={`transition-colors hover:bg-cyan-50/40 ${isDue ? 'bg-amber-50/30' : ''}`}
                  >
                    <td className="px-5 py-3.5">
                      <div className="bp-lcd-font font-extrabold text-slate-900">{dev.id}</div>
                      <div className="text-xs text-slate-500">{dev.label}</div>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-slate-600">
                      {formatDeviceType(dev.device_type)}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">{dev.sub_centre}</td>
                    <td className="bp-lcd-font px-5 py-3.5 font-extrabold text-slate-900">
                      {Math.round(dev.prior_reliable * 100)}%
                    </td>
                    <td className="bp-lcd-font px-5 py-3.5 text-xs text-slate-600">
                      {dev.last_buddy_check_days_ago}d ago
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ring-1 ring-inset ${statusPill(
                          dev.status,
                        )}`}
                      >
                        {dev.status === 'trusted' && <IconAcceptSeal className="h-3 w-3" />}
                        {dev.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Readings Audit Log */}
      <div className="glass-panel overflow-hidden rounded-3xl">
        <div className="border-b border-cyan-900/10 bg-white/60 px-5 py-4">
          <h3 className="text-sm font-extrabold text-slate-900">Recent Verification Log</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Monitor</th>
                <th className="px-5 py-3">Reading</th>
                <th className="px-5 py-3">Decision</th>
                <th className="px-5 py-3">Flip Risk</th>
                <th className="px-5 py-3">Posterior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {readings.slice(0, 8).map((r) => (
                <tr key={r.reading_id} className="hover:bg-cyan-50/35">
                  <td className="bp-lcd-font px-5 py-3 font-bold text-slate-900">{r.monitor_id}</td>
                  <td className="bp-lcd-font px-5 py-3 font-bold text-slate-800">
                    {r.sbp}/{r.dbp} <span className="font-sans text-xs font-normal text-slate-400">mmHg</span>
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${stepPill(
                        r.next_step,
                      )}`}
                    >
                      {r.verified_urgent ? 'VERIFIED URGENT' : r.next_step}
                    </span>
                  </td>
                  <td className="bp-lcd-font px-5 py-3 text-xs font-bold text-slate-700">
                    {(r.decision_risk * 100).toFixed(1)}%
                  </td>
                  <td className="bp-lcd-font px-5 py-3 text-xs font-bold text-slate-700">
                    {Math.round(r.posterior_reliable * 100)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
};
