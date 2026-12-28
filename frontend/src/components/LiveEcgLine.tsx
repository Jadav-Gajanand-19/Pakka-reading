import React from 'react';
import { motion } from 'framer-motion';

interface LiveEcgLineProps {
  pulse?: number | null;
  color?: string;
  className?: string;
}

/**
 * Continuously scrolling glowing SVG heartbeat waveform.
 * Sweep speed adapts smoothly to the patient's live pulse rate (bpm).
 */
export const LiveEcgLine: React.FC<LiveEcgLineProps> = ({
  pulse = 72,
  color = '#22d3ee',
  className = '',
}) => {
  const bpm = pulse && pulse > 30 && pulse < 220 ? pulse : 72;
  // Faster sweep at higher BPM (e.g. 96 bpm -> ~1.55s, 68 bpm -> ~2.2s)
  const duration = Math.max(0.9, Math.min(2.8, 150 / bpm));

  const d =
    'M0 24 H34 L42 24 L48 16 L54 24 H66 L72 28 L80 4 L88 40 L94 24 H108 L116 14 L126 24 H180 ' +
    'L214 24 L222 16 L228 24 H240 L246 28 L254 4 L262 40 L268 24 H282 L290 14 L300 24 H360';

  return (
    <div className={`relative overflow-hidden ${className}`} aria-hidden="true">
      <svg viewBox="0 0 360 46" className="h-9 w-full" preserveAspectRatio="none">
        <defs>
          <filter id="ecg-glow" x="-20%" y="-40%" width="140%" height="180%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="ecg-fade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={color} stopOpacity="0.08" />
            <stop offset="65%" stopColor={color} stopOpacity="0.85" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="1" />
          </linearGradient>
        </defs>

        {/* Faint baseline trace */}
        <path d={d} fill="none" stroke={color} strokeOpacity="0.18" strokeWidth="1.5" />

        {/* Live sweeping glowing pulse trace */}
        <motion.path
          d={d}
          fill="none"
          stroke="url(#ecg-fade)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#ecg-glow)"
          initial={{ pathLength: 0.28, pathOffset: 0 }}
          animate={{ pathOffset: [0, 1] }}
          transition={{ duration, repeat: Infinity, ease: 'linear' }}
        />
      </svg>
    </div>
  );
};
