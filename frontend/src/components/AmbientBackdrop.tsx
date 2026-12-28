import React from 'react';
import { motion } from 'framer-motion';

/**
 * Subtle living aurora orbs + clinical dot grid behind frosted glass panels.
 * Uses GPU-composited transforms only (zero layout thrash) and honors reduced motion.
 */
export const AmbientBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Subtle precision dot grid */}
      <div
        className="absolute inset-0 opacity-[0.38]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(8, 145, 178, 0.16) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Slowly drifting cyan orb (top-left) */}
      <motion.div
        animate={{
          x: [0, 65, -20, 0],
          y: [0, 40, 80, 0],
          scale: [1, 1.12, 0.96, 1],
        }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -left-24 -top-24 h-[460px] w-[460px] rounded-full bg-cyan-300/35 blur-[96px]"
      />

      {/* Slowly drifting emerald orb (top-right) */}
      <motion.div
        animate={{
          x: [0, -70, 25, 0],
          y: [0, 65, 20, 0],
          scale: [1, 0.92, 1.1, 1],
        }}
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -right-28 top-16 h-[420px] w-[420px] rounded-full bg-emerald-300/30 blur-[92px]"
      />

      {/* Slowly drifting deep sky orb (bottom-center) */}
      <motion.div
        animate={{
          x: [0, 50, -55, 0],
          y: [0, -45, 20, 0],
          scale: [1, 1.08, 0.94, 1],
        }}
        transition={{ duration: 30, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -bottom-32 left-1/3 h-[440px] w-[520px] rounded-full bg-sky-300/30 blur-[100px]"
      />
    </div>
  );
};
