import React from 'react';

/**
 * Lightweight, zero-jank ambient backdrop.
 * Uses pure static GPU-composited radial gradients + dot pattern instead of
 * continuously animating 100px Gaussian-blurred DOM nodes that stall mobile GPUs.
 */
export const AmbientBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div
        className="absolute inset-0 opacity-[0.34]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(8, 145, 178, 0.15) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 12% 10%, rgba(34, 211, 238, 0.22), transparent 42%), ' +
            'radial-gradient(circle at 88% 14%, rgba(16, 185, 129, 0.18), transparent 40%), ' +
            'radial-gradient(circle at 50% 92%, rgba(56, 189, 248, 0.18), transparent 46%)',
        }}
      />
    </div>
  );
};
