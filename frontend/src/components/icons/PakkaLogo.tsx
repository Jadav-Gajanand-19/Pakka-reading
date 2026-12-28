import React from 'react';

interface PakkaLogoProps {
  className?: string;
  size?: number;
}

/**
 * Pakka Reading Emblem:
 * - Rounded ocean-cyan -> emerald clinical housing
 * - Camera viewfinder brackets (Gemini Vision LCD scan)
 * - Live systolic pulse waveform resolving into a verified checkmark ("Pakka" = verified)
 */
export const PakkaLogoMark: React.FC<PakkaLogoProps> = ({ className = '', size = 40 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Pakka Reading logo"
    >
      <defs>
        <linearGradient id="pakka-logo-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0891B2" />
          <stop offset="52%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id="pakka-logo-sheen" x1="12" y1="5" x2="46" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <filter id="pakka-logo-glow" x="0" y="0" width="64" height="64" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#083344" floodOpacity="0.32" />
        </filter>
      </defs>

      {/* Main Clinical Badge Body */}
      <rect x="3" y="3" width="58" height="58" rx="17" fill="url(#pakka-logo-bg)" />
      <rect
        x="4.5"
        y="4.5"
        width="55"
        height="55"
        rx="15.5"
        stroke="#A5F3FC"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />

      {/* Camera Scan Viewfinder Brackets */}
      <path
        d="M15 21V16.8C15 15.25 16.25 14 17.8 14H22M42 14H46.2C47.75 14 49 15.25 49 16.8V21M49 43V47.2C49 48.75 47.75 50 46.2 50H42M22 50H17.8C16.25 50 15 48.75 15 47.2V43"
        stroke="#CFFAFE"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeOpacity="0.9"
      />

      {/* Subtle LCD Horizon Line */}
      <line x1="18" y1="35" x2="46" y2="35" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="2 3" />

      {/* Pulse Waveform Resolving into a Verified Checkmark */}
      <path
        d="M14.5 35H21.5L25.5 25.5L30.2 41L34.4 30.8L38.8 36.8L49.2 22.8"
        stroke="#FFFFFF"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#pakka-logo-glow)"
      />

      {/* Verified Trust Beacon Node */}
      <circle cx="49.2" cy="22.8" r="4.2" fill="#6EE7B7" stroke="#FFFFFF" strokeWidth="1.6" />

      {/* Top Glass Sheen */}
      <path d="M20 3H44C53.39 3 61 10.61 61 20V25C50 18 22 28 3 32V20C3 10.61 10.61 3 20 3Z" fill="url(#pakka-logo-sheen)" />
    </svg>
  );
};
