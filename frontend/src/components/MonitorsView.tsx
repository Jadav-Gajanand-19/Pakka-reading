import React from 'react';
import { motion } from 'framer-motion';
import { Clock } from 'lucide-react';
import {
  IconBpCuff,
  IconGlucoDrop,
  IconHbMeter,
  IconOxPulse,
  IconScaleTare,
  IconTrustSeal,
} from './icons/PakkaIcons';
import type { MonitorRecord } from '../types';
import { TiltCard } from './TiltCard';

interface MonitorsViewProps {
  monitors: MonitorRecord[];
}

function deviceIcon(type: MonitorRecord['device_type']) {
  switch (type) {
    case 'bp_monitor':
      return <IconBpCuff className="h-5 w-5 text-cyan-700" />;
    case 'glucometer':
      return <IconGlucoDrop className="h-5 w-5 text-sky-700" />;
    case 'hemoglobin_meter':
      return <IconHbMeter className="h-5 w-5 text-teal-700" />;
    case 'pulse_oximeter':
      return <IconOxPulse className="h-5 w-5 text-emerald-700" />;
    case 'weighing_scale':
      return <IconScaleTare className="h-5 w-5 text-slate-700" />;
  }
}

function deviceTypeLabel(type: MonitorRecord['device_type']) {
  switch (type) {
    case 'bp_monitor':
      return 'BP Monitor';
    case 'glucometer':
      return 'Glucometer';
    case 'hemoglobin_meter':
      return 'Hb Meter';
    case 'pulse_oximeter':
      return 'Pulse Oximeter';
    case 'weighing_scale':
      return 'Weighing Scale';
  }
}

function statusPill(status: MonitorRecord['status']) {
  switch (status) {
    case 'trusted':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
    case 'watch':
      return 'bg-amber-50 text-amber-700 ring-amber-200';
    case 'drifted':
      return 'bg-rose-50 text-rose-700 ring-rose-200';
    case 'overdue':
      return 'bg-rose-50 text-rose-800 ring-rose-300';
  }
}

function barFill(val: number) {
  if (val >= 0.75) return 'from-emerald-500 to-teal-500';
  if (val >= 0.5) return 'from-amber-400 to-orange-500';
  return 'from-rose-500 to-red-600';
}

export const MonitorsView: React.FC<MonitorsViewProps> = ({ monitors }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-slate-900">
            Stickered Fleet Monitors
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Live Bayesian prior reliability and Buddy Check status across BP monitors, glucometers, and hemoglobin meters.
          </p>
        </div>
        <span className="glass-panel rounded-full px-3.5 py-1.5 text-xs font-bold text-cyan-900">
          {monitors.length} devices tracked
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {monitors.map((mon, idx) => {
          const pctVal = Math.round(mon.prior_reliable * 100);
          return (
            <motion.div
              key={mon.id}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: idx * 0.045, ease: [0.22, 1, 0.36, 1] }}
            >
              <TiltCard
                maxTilt={5}
                className="glass-panel flex h-full flex-col justify-between rounded-3xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-50 to-emerald-50 ring-1 ring-inset ring-cyan-200/70">
                        {deviceIcon(mon.device_type)}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="bp-lcd-font text-base font-extrabold text-slate-900">
                            {mon.id}
                          </span>
                          {mon.is_reference && (
                            <span title="Reference Monitor">
                              <IconTrustSeal className="h-4 w-4 text-emerald-600" />
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-medium text-slate-500">
                          {deviceTypeLabel(mon.device_type)}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ring-1 ring-inset ${statusPill(
                        mon.status,
                      )}`}
                    >
                      {mon.status}
                    </span>
                  </div>

                  <div className="mt-3.5 text-sm font-bold text-slate-800">{mon.label}</div>
                  <div className="mt-0.5 text-xs font-medium text-slate-500">{mon.sub_centre}</div>

                  {/* Animated Prior Reliability Bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-500">Prior Reliability</span>
                      <span className="bp-lcd-font font-extrabold text-slate-900">{pctVal}%</span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pctVal}%` }}
                        transition={{ duration: 0.7, delay: idx * 0.05 + 0.1, ease: [0.22, 1, 0.36, 1] }}
                        className={`h-full rounded-full bg-gradient-to-r ${barFill(
                          mon.prior_reliable,
                        )}`}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-cyan-900/10 pt-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="block text-slate-400">Last Buddy Δ</span>
                      <span className="bp-lcd-font font-bold text-slate-800">
                        {mon.device_type === 'bp_monitor'
                          ? `${mon.last_buddy_delta_sbp > 0 ? '+' : ''}${mon.last_buddy_delta_sbp} / ${
                              mon.last_buddy_delta_dbp > 0 ? '+' : ''
                            }${mon.last_buddy_delta_dbp} mmHg`
                          : `${mon.last_buddy_delta_sbp > 0 ? '+' : ''}${mon.last_buddy_delta_sbp}`}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-slate-400">Days Since Check</span>
                      <span className="bp-lcd-font inline-flex items-center justify-end gap-1 font-bold text-slate-800">
                        <Clock className="h-3 w-3 text-cyan-600" />
                        {mon.last_buddy_check_days_ago}d ago
                      </span>
                    </div>
                  </div>
                  {mon.notes && (
                    <p className="mt-2.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                      {mon.notes}
                    </p>
                  )}
                </div>
              </TiltCard>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
};
