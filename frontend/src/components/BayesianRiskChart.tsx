import React, { useMemo } from 'react';
import { motion } from 'framer-motion';

interface BayesianRiskChartProps {
  sbp: number;
  biasSbp: number;
  sigmaSbp: number;
  cutoff?: number;
  flipRisk: number;
  className?: string;
}

/**
 * Animated Gaussian PDF visualizer showing the patient's bias-corrected
 * systolic BP distribution relative to India's CPHC-NCD cutoff (140 or 180 mmHg).
 * Shaded area shows the exact "decision flip" probability mass caused by noise.
 */
export const BayesianRiskChart: React.FC<BayesianRiskChartProps> = ({
  sbp,
  biasSbp,
  sigmaSbp,
  cutoff = 140,
  flipRisk,
  className = '',
}) => {
  const mean = sbp - biasSbp;
  const sigma = Math.max(2.0, sigmaSbp);

  const chart = useMemo(() => {
    const minX = Math.min(95, mean - sigma * 3.5, cutoff - 28);
    const maxX = Math.max(195, mean + sigma * 3.5, cutoff + 28);
    const W = 520;
    const H = 160;
    const padL = 24;
    const padR = 24;
    const padT = 26;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const toX = (val: number) => padL + ((val - minX) / (maxX - minX)) * plotW;
    const pdf = (x: number) =>
      Math.exp(-0.5 * Math.pow((x - mean) / sigma, 2)) / (sigma * Math.sqrt(2 * Math.PI));

    const maxPdf = pdf(mean);
    const toY = (val: number) => padT + plotH - (val / maxPdf) * (plotH * 0.88);

    const steps = 110;
    const pts: Array<{ x: number; y: number; v: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const v = minX + ((maxX - minX) * i) / steps;
      pts.push({ v, x: toX(v), y: toY(pdf(v)) });
    }

    const obsAbove = sbp >= cutoff;
    // Flip region is the opposite side of cutoff relative to observed reading
    const flipPts = pts.filter((p) => (obsAbove ? p.v <= cutoff : p.v >= cutoff));

    const linePath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const baseY = padT + plotH;
    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`;

    let flipPath = '';
    if (flipPts.length >= 2) {
      flipPath =
        flipPts
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ') +
        ` L ${flipPts[flipPts.length - 1].x.toFixed(1)} ${baseY} L ${flipPts[0].x.toFixed(1)} ${baseY} Z`;
    }

    return {
      W,
      H,
      baseY,
      padT,
      linePath,
      areaPath,
      flipPath,
      obsX: toX(sbp),
      meanX: toX(mean),
      cutoffX: toX(cutoff),
      cutoff180X: maxX >= 178 ? toX(180) : null,
      tickVals: [100, 120, 140, 160, 180].filter((t) => t >= minX + 4 && t <= maxX - 4),
      toX,
    };
  }, [sbp, mean, sigma, cutoff]);

  const riskTone =
    flipRisk >= 0.25 ? '#dc2626' : flipRisk >= 0.1 ? '#d97706' : '#059669';

  return (
    <div className={`rounded-2xl border border-cyan-900/10 bg-white/90 p-4 shadow-sm ${className}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-700">
            Posterior Distribution vs CPHC-NCD Cutoff
          </h4>
          <p className="text-[11px] text-slate-500">
            Shaded region = probability measurement noise flips the clinical decision
          </p>
        </div>
        <div
          className="bp-lcd-font inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white shadow-sm"
          style={{ backgroundColor: riskTone }}
        >
          Flip Risk: {(flipRisk * 100).toFixed(1)}%
        </div>
      </div>

      <svg
        viewBox={`0 0 ${chart.W} ${chart.H}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label={`Gaussian BP distribution centered at ${mean.toFixed(0)} mmHg with standard deviation ${sigma.toFixed(1)} mmHg relative to ${cutoff} mmHg cutoff.`}
      >
        <defs>
          <linearGradient id="bayes-bell-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0891b2" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0891b2" stopOpacity="0.03" />
          </linearGradient>
          <linearGradient id="bayes-flip-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={riskTone} stopOpacity="0.58" />
            <stop offset="100%" stopColor={riskTone} stopOpacity="0.16" />
          </linearGradient>
        </defs>

        {/* Baseline */}
        <line
          x1="20"
          y1={chart.baseY}
          x2={chart.W - 20}
          y2={chart.baseY}
          stroke="#cbd5e1"
          strokeWidth="1.2"
        />

        {/* Full Gaussian Fill */}
        <motion.path
          d={chart.areaPath}
          fill="url(#bayes-bell-fill)"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45 }}
        />

        {/* Shaded Flip Risk Region */}
        {chart.flipPath && (
          <motion.path
            d={chart.flipPath}
            fill="url(#bayes-flip-fill)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.55, delay: 0.1 }}
          />
        )}

        {/* Bell Curve Stroke */}
        <motion.path
          d={chart.linePath}
          fill="none"
          stroke="#0891b2"
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />

        {/* Cutoff Vertical Line */}
        <line
          x1={chart.cutoffX}
          y1={chart.padT - 8}
          x2={chart.cutoffX}
          y2={chart.baseY}
          stroke={riskTone}
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        <text
          x={chart.cutoffX}
          y={chart.padT - 12}
          textAnchor="middle"
          fontSize="10"
          fontWeight="800"
          fill={riskTone}
        >
          {cutoff} mmHg
        </text>

        {/* Secondary 180 Urgent Reference Line if visible */}
        {chart.cutoff180X && cutoff !== 180 && (
          <>
            <line
              x1={chart.cutoff180X}
              y1={chart.padT}
              x2={chart.cutoff180X}
              y2={chart.baseY}
              stroke="#991b1b"
              strokeWidth="1.2"
              strokeDasharray="3 4"
              opacity="0.55"
            />
            <text
              x={chart.cutoff180X}
              y={chart.padT - 4}
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill="#991b1b"
              opacity="0.7"
            >
              180
            </text>
          </>
        )}

        {/* Bias-corrected mean pin */}
        {Math.abs(biasSbp) > 1 && (
          <line
            x1={chart.meanX}
            y1={chart.padT + 8}
            x2={chart.meanX}
            y2={chart.baseY}
            stroke="#0e7490"
            strokeWidth="1.2"
            strokeDasharray="2 3"
          />
        )}

        {/* Observed Reading Marker with live sonar pulse */}
        <motion.circle
          cx={chart.obsX}
          cy={chart.baseY}
          r="5.5"
          fill="none"
          stroke={riskTone}
          strokeWidth="2"
          initial={{ r: 5.5, opacity: 0.8 }}
          animate={{ r: 15, opacity: 0 }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
        />
        <circle cx={chart.obsX} cy={chart.baseY} r="5.5" fill="#0f172a" stroke="#ffffff" strokeWidth="2" />
        <text
          x={chart.obsX}
          y={chart.baseY + 26}
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="800"
          fill="#0f172a"
        >
          OBS {sbp}
        </text>

        {/* X-Axis Ticks */}
        {chart.tickVals.map((tick) => (
          <text
            key={tick}
            x={chart.toX(tick)}
            y={chart.baseY + 13}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="600"
            fill="#64748b"
          >
            {tick}
          </text>
        ))}
      </svg>
    </div>
  );
};
