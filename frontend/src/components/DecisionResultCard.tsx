import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  ShieldAlert,
  Square,
} from 'lucide-react';
import {
  IconAcceptSeal,
  IconAudioWave,
  IconRejectGate,
  IconRepeatCycle,
  IconSparkGemini,
  IconSwitchDevice,
  IconUrgentBeacon,
} from './icons/PakkaIcons';
import type { Lang, NextStep, VerifyReadingResponse } from '../types';
import { UI_TEXT, speakText, stopSpeaking } from '../lib/i18n';
import { TiltCard } from './TiltCard';
import { BayesianRiskChart } from './BayesianRiskChart';

interface DecisionResultCardProps {
  result: VerifyReadingResponse;
  lang: Lang;
  onLogRepeat: (result: VerifyReadingResponse) => void;
  onSwitchToMon01: (result: VerifyReadingResponse) => void;
  onStartNew: () => void;
}

const STEP_STYLES: Record<
  NextStep,
  {
    headerGradient: string;
    shadowClass: string;
    border: string;
    badgeBg: string;
    icon: React.ReactNode;
    accentText: string;
    pillBg: string;
  }
> = {
  Accept: {
    headerGradient: 'from-emerald-50/90 via-teal-50/70 to-white/90',
    shadowClass: 'shadow-glow-emerald',
    border: 'border-emerald-200/90',
    badgeBg: 'bg-gradient-to-br from-emerald-500 to-teal-600',
    icon: <IconAcceptSeal className="h-7 w-7 text-white" />,
    accentText: 'text-emerald-800',
    pillBg: 'bg-emerald-100/80 text-emerald-800',
  },
  Repeat: {
    headerGradient: 'from-amber-50/90 via-orange-50/50 to-white/90',
    shadowClass: 'shadow-glow-amber',
    border: 'border-amber-200/90',
    badgeBg: 'bg-gradient-to-br from-amber-500 to-orange-600',
    icon: <IconRepeatCycle className="h-7 w-7 text-white" />,
    accentText: 'text-amber-800',
    pillBg: 'bg-amber-100/80 text-amber-800',
  },
  Switch: {
    headerGradient: 'from-rose-50/90 via-red-50/50 to-white/90',
    shadowClass: 'shadow-glow-red',
    border: 'border-rose-200/90',
    badgeBg: 'bg-gradient-to-br from-rose-500 to-red-600',
    icon: <IconSwitchDevice className="h-7 w-7 text-white" />,
    accentText: 'text-rose-800',
    pillBg: 'bg-rose-100/80 text-rose-800',
  },
  Reject: {
    headerGradient: 'from-red-50/95 via-rose-50/60 to-white/90',
    shadowClass: 'shadow-glow-red',
    border: 'border-red-300/90',
    badgeBg: 'bg-gradient-to-br from-red-600 to-rose-700',
    icon: <IconRejectGate className="h-7 w-7 text-white" />,
    accentText: 'text-red-900',
    pillBg: 'bg-red-100/90 text-red-900',
  },
};

function pct(val: number): string {
  return `${Math.round(Math.max(0, Math.min(1, val)) * 100)}%`;
}

function barGradient(val: number, invert = false): string {
  const score = invert ? 1 - val : val;
  if (score >= 0.75) return 'from-emerald-500 to-teal-500';
  if (score >= 0.45) return 'from-amber-400 to-orange-500';
  return 'from-rose-500 to-red-600';
}

export const DecisionResultCard: React.FC<DecisionResultCardProps> = ({
  result,
  lang,
  onLogRepeat,
  onSwitchToMon01,
  onStartNew,
}) => {
  const t = UI_TEXT[lang];
  const [speaking, setSpeaking] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  const style = STEP_STYLES[result.next_step];
  const { bayesian } = result;
  const speechText =
    result.localized_speech?.[lang] || result.localized_speech?.en || result.recommended_action;

  const handleToggleSpeech = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    const ok = speakText(speechText, lang, () => setSpeaking(false));
    if (!ok) setSpeaking(false);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-4"
    >
      {/* Verified Urgent Banner */}
      {result.verified_urgent && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-2xl border-2 border-red-700 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 p-5 text-white shadow-glow-red"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
              <IconUrgentBeacon className="h-6 w-6 text-white" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-lg bg-white px-2.5 py-0.5 text-xs font-extrabold tracking-wider text-red-700 shadow-sm">
                  {t.verifiedUrgent}
                </span>
                <span className="bp-lcd-font text-base font-bold text-red-50">
                  {result.sbp} / {result.dbp} mmHg
                </span>
              </div>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-white">
                Immediate referral advised per CPHC-NCD protocol. Keep the patient seated calmly,
                recheck symptoms (chest pain, breathlessness, vision change, headache), and escalate
                to PHC/MO immediately.
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Main Glassmorphic 3D Result Card */}
      <TiltCard maxTilt={2.2} className={`rounded-3xl border ${style.border} glass-panel-strong ${style.shadowClass}`}>
        {/* Top Banner */}
        <div className={`border-b ${style.border} bg-gradient-to-r ${style.headerGradient} px-5 py-5 sm:px-7`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <motion.div
                initial={{ scale: 0.7, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg ${style.badgeBg}`}
              >
                {style.icon}
              </motion.div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
                  {t.nextStep}
                </div>
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className={`text-3xl font-black tracking-tight ${style.accentText}`}>
                    {result.next_step}
                  </span>
                  <span className="bp-lcd-font rounded-lg bg-white/80 px-2.5 py-0.5 text-sm font-bold text-slate-700 ring-1 ring-inset ring-slate-200">
                    {result.sbp} / {result.dbp} mmHg
                    {result.pulse ? ` · ${result.pulse} bpm` : ''}
                  </span>
                </div>
              </div>
            </div>

            {/* Voice Output Button */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={handleToggleSpeech}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold shadow-sm transition-all ${
                speaking
                  ? 'border-cyan-700 bg-cyan-700 text-white shadow-glow'
                  : 'border-cyan-900/15 bg-white/90 text-slate-800 hover:border-cyan-400 hover:bg-cyan-50 hover:text-cyan-900'
              }`}
            >
              {speaking ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  {t.stopSpeech}
                </>
              ) : (
                <>
                  <IconAudioWave className="h-4 w-4 text-cyan-700" />
                  {t.speakAction} ({lang.toUpperCase()})
                </>
              )}
            </motion.button>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-5 p-5 sm:p-7">
          <div className="space-y-2">
            <h3 className="text-xl font-extrabold tracking-tight text-slate-900">{result.headline}</h3>
            <p className="text-sm leading-relaxed text-slate-600">{result.explanation}</p>
          </div>

          {/* Recommended Action Callout */}
          <div className="rounded-2xl border border-cyan-200/90 bg-gradient-to-r from-cyan-50/80 to-emerald-50/60 p-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-600 text-white shadow-sm">
                <Info className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-800">
                  Recommended Action
                </div>
                <p className="text-sm font-semibold leading-relaxed text-cyan-950">
                  {result.recommended_action}
                </p>
                {lang !== 'en' && result.localized_speech?.[lang] && (
                  <p className="pt-1 text-sm font-medium text-cyan-800">{result.localized_speech[lang]}</p>
                )}
              </div>
            </div>
          </div>

          {/* Hard Vetoes */}
          {bayesian.hard_vetoes && bayesian.hard_vetoes.length > 0 && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-800">
                <ShieldAlert className="h-4 w-4" />
                Safety Gate Triggered
              </div>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-rose-900">
                {bayesian.hard_vetoes.map((veto, i) => (
                  <li key={i}>{veto}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Bayesian Trust & Decision Risk Breakdown */}
          <div className="rounded-2xl border border-cyan-900/10 bg-slate-50/70 p-4 sm:p-5">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-600">
                Bayesian Trust & Decision Risk Engine
              </h4>
              <span className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-cyan-900 ring-1 ring-inset ring-cyan-200">
                {result.monitor_id} · Cutoff {bayesian.nearest_cutoff}
              </span>
            </div>

            {/* Interactive Gaussian Bayesian Cutoff-Flip Visualizer */}
            <div className="mb-4">
              <BayesianRiskChart
                sbp={result.sbp}
                biasSbp={bayesian.bias_sbp}
                sigmaSbp={bayesian.effective_sigma_sbp}
                cutoff={bayesian.nearest_cutoff.includes('180') ? 180 : 140}
                flipRisk={bayesian.decision_risk}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {/* Reliability Prior -> Posterior */}
              <div className="space-y-2.5 rounded-2xl border border-white bg-white/90 p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500">Prior → Posterior Trust</span>
                  <span className="bp-lcd-font font-bold text-slate-900">
                    {pct(bayesian.prior_reliable)} → {pct(bayesian.posterior_reliable)}
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: pct(bayesian.prior_reliable) }}
                      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full rounded-full bg-slate-400"
                    />
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: pct(bayesian.posterior_reliable) }}
                      transition={{ duration: 0.8, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                      className={`h-full rounded-full bg-gradient-to-r ${barGradient(
                        bayesian.posterior_reliable,
                      )}`}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>Prior: {bayesian.prior_reliable.toFixed(2)}</span>
                  <span>Posterior: {bayesian.posterior_reliable.toFixed(2)}</span>
                </div>
              </div>

              {/* Effective Uncertainty */}
              <div className="flex flex-col justify-between rounded-2xl border border-white bg-white/90 p-4 shadow-sm">
                <div className="text-xs font-semibold text-slate-500">Effective Uncertainty (σ)</div>
                <div className="mt-1.5 flex items-baseline gap-3">
                  <span className="bp-lcd-font text-3xl font-extrabold text-slate-900">
                    ±{bayesian.effective_sigma_sbp.toFixed(1)}
                    <span className="font-sans text-xs font-semibold text-slate-500"> mmHg SBP</span>
                  </span>
                  <span className="bp-lcd-font text-sm font-bold text-slate-600">
                    ±{bayesian.effective_sigma_dbp.toFixed(1)} DBP
                  </span>
                </div>
                {(bayesian.bias_sbp !== 0 || bayesian.bias_dbp !== 0) && (
                  <div className="mt-1.5 inline-flex w-fit items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                    Device bias: {bayesian.bias_sbp > 0 ? '+' : ''}
                    {bayesian.bias_sbp.toFixed(1)} / {bayesian.bias_dbp > 0 ? '+' : ''}
                    {bayesian.bias_dbp.toFixed(1)} mmHg
                  </div>
                )}
              </div>
            </div>

            {/* Cutoff Flip Risk Bars */}
            <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
              {[
                { label: '140/90 Cutoff-Flip Risk', val: bayesian.flip_risk_140_90 },
                { label: '180/110 Cutoff-Flip Risk', val: bayesian.flip_risk_180_110 },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white bg-white/90 p-3.5 shadow-sm">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-600">{item.label}</span>
                    <span className="bp-lcd-font font-bold text-slate-900">{pct(item.val)}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: pct(item.val) }}
                      transition={{ duration: 0.75, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className={`h-full rounded-full bg-gradient-to-r ${barGradient(item.val, true)}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Collapsible Likelihood Notes */}
            {bayesian.likelihood_notes && bayesian.likelihood_notes.length > 0 && (
              <div className="mt-3.5">
                <button
                  type="button"
                  onClick={() => setShowNotes((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-cyan-800 hover:text-cyan-950"
                >
                  {showNotes ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  Likelihood & Evidence Notes ({bayesian.likelihood_notes.length})
                </button>
                <AnimatePresence>
                  {showNotes && (
                    <motion.ul
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-2 space-y-1.5 overflow-hidden rounded-xl border border-cyan-100 bg-white/95 p-3.5 text-xs text-slate-700"
                    >
                      {bayesian.likelihood_notes.map((note, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-600" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* Actionable Follow-Up Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {result.next_step === 'Repeat' && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onLogRepeat(result)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-5 py-3 text-sm font-bold text-white shadow-glow-amber transition-transform hover:-translate-y-0.5"
              >
                <IconRepeatCycle className="h-4 w-4" />
                {t.logRepeat}
              </motion.button>
            )}

            {result.next_step === 'Switch' && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onSwitchToMon01(result)}
                className="btn-primary-gradient inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white"
              >
                <IconSwitchDevice className="h-4 w-4" />
                {t.retakeOnMon01}
              </motion.button>
            )}

            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-4 py-3 text-sm font-semibold text-slate-700 transition-all hover:border-cyan-300 hover:bg-cyan-50/50 hover:text-cyan-900"
            >
              Check Another Reading
            </button>

            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-slate-100/90 px-3 py-1 text-[11px] font-semibold text-slate-600">
              <IconSparkGemini className="h-3 w-3 text-cyan-600" />
              {result.agent_mode === 'live_gemini' ? 'Live Gemini 3.5' : 'Deterministic Engine'} ·{' '}
              {result.reading_id.slice(0, 8)}
            </span>
          </div>
        </div>
      </TiltCard>

      {!result.verified_urgent && bayesian.decision_risk >= 0.25 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/90 bg-amber-50/80 px-4 py-3 text-xs font-medium text-amber-900 backdrop-blur-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Decision risk is elevated ({pct(bayesian.decision_risk)}). Verifying with a rested
            repeat or a trusted reference monitor protects the patient from misclassification.
          </span>
        </div>
      )}
    </motion.section>
  );
};
