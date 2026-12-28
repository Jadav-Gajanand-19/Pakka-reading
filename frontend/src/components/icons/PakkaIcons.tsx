import React from 'react';

interface IconProps {
  className?: string;
}

/** Check Reading — monitor frame with live systolic pulse resolving into a check dot */
export const IconVerifyPulse: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="3.5" width="19" height="17" rx="4.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.75" />
    <path d="M5.5 13H8.5L10.3 8.5L12.6 15.5L14.5 11.5L16.2 13.5L18.8 9.2" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="18.8" cy="9.2" r="1.4" fill="currentColor" />
  </svg>
);

/** Buddy Check — dual overlapping monitors with ISO sync arrows */
export const IconBuddySync: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="4" width="10.5" height="12.5" rx="2.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.7" />
    <rect x="11" y="7.5" width="10.5" height="12.5" rx="2.5" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.7" />
    <path d="M5.5 10.5H10M14 14H18.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M16 4.5L18.5 4.5M18.5 4.5V7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8 19.5H5.5M5.5 19.5V17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Fleet Monitors — calibrated stickered medical devices grid */
export const IconFleetGrid: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="3" width="8" height="8" rx="2.2" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" />
    <rect x="13" y="3" width="8" height="8" rx="2.2" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.7" />
    <rect x="3" y="13" width="8" height="8" rx="2.2" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.7" />
    <circle cx="17" cy="17" r="4" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" />
    <path d="M15.4 17L16.5 18.1L18.7 15.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Supervisor Dashboard — sub-centre analytics bars + reliability arc */
export const IconSubCentreChart: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="12" width="4" height="8" rx="1.4" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.6" />
    <rect x="10" y="7" width="4" height="13" rx="1.4" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.6" />
    <rect x="16.5" y="4" width="4" height="16" rx="1.4" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.6" />
    <path d="M3 20.5H21" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

/** Gemini AI / Vision star mark */
export const IconSparkGemini: React.FC<IconProps> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.5C12.7 7.8 16.2 11.3 21.5 12C16.2 12.7 12.7 16.2 12 21.5C11.3 16.2 7.8 12.7 2.5 12C7.8 11.3 11.3 7.8 12 2.5Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
  </svg>
);

/** Reset Demo circular arrow */
export const IconResetCycle: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M4.5 7.5V12H9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** BP Monitor Device Icon — beveled body, LCD, cuff tube */
export const IconBpCuff: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="6" y="3" width="14" height="18" rx="3.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.7" />
    <rect x="8.5" y="5.5" width="9" height="8" rx="1.6" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.4" />
    <path d="M10 10H11.5L12.5 7.8L13.7 11.5L14.8 9.6H16" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="13" cy="17.2" r="1.6" fill="currentColor" />
    <path d="M6 12H4C2.9 12 2 12.9 2 14V18.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

/** Glucometer Device Icon — calibrated drop + strip */
export const IconGlucoDrop: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3C12 3 5.5 10.2 5.5 14.5C5.5 18.1 8.4 21 12 21C15.6 21 18.5 18.1 18.5 14.5C18.5 10.2 12 3 12 3Z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M9.2 15.2C9.2 16.9 10.5 18.2 12.2 18.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

/** Hemoglobin Meter Icon — optical cuvette chamber */
export const IconHbMeter: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M8 3.5H16M10 3.5V9.5L5.8 17.5C5.1 18.8 6.1 20.5 7.6 20.5H16.4C17.9 20.5 18.9 18.8 18.2 17.5L14 9.5V3.5" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8.3 14.5H15.7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

/** Camera Scan — LCD viewfinder brackets + shutter */
export const IconCameraScan: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="12" cy="12" r="3.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.75" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
  </svg>
);

/** Upload Photo Frame */
export const IconUploadLcd: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M4 16v2a2.5 2.5 0 0 0 2.5 2.5h11A2.5 2.5 0 0 0 20 18v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M12 15V4.5M12 4.5L7.5 9M12 4.5L16.5 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Reference Trust Seal */
export const IconTrustSeal: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.5L4.5 5.6V11.8C4.5 16.4 7.7 20.4 12 21.6C16.3 20.4 19.5 16.4 19.5 11.8V5.6L12 2.5Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <path d="M8.8 12.2L11 14.4L15.4 9.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Accept Verdict Icon */
export const IconAcceptSeal: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" />
    <path d="M7.8 12.3L10.7 15.2L16.5 9.2" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Repeat Verdict Icon */
export const IconRepeatCycle: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M19.5 12a7.5 7.5 0 0 1-12.8 5.3M4.5 12a7.5 7.5 0 0 1 12.8-5.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M17.3 3.5V7H13.8M6.7 20.5V17H10.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="2" fill="currentColor" />
  </svg>
);

/** Switch Device Verdict Icon */
export const IconSwitchDevice: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 8.5H17.5M17.5 8.5L14 5M17.5 8.5L14 12" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M19.5 15.5H6.5M6.5 15.5L10 12M6.5 15.5L10 19" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Reject Hard Veto Icon */
export const IconRejectGate: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M9 9L15 15M15 9L9 15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

/** Verified Urgent Beacon Icon */
export const IconUrgentBeacon: React.FC<IconProps> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 3L21.5 19.5H2.5L12 3Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
    <path d="M12 9.2V13.8" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
    <circle cx="12" cy="16.8" r="1.2" fill="currentColor" />
  </svg>
);

/** Voice Output Soundwave Icon */
export const IconAudioWave: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 9.5H8L12.5 5.5V18.5L8 14.5H4.5V9.5Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
    <path d="M16 9.2C17.1 10.2 17.7 11.1 17.7 12C17.7 12.9 17.1 13.8 16 14.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M18.6 6.8C20.3 8.4 21.1 10.1 21.1 12C21.1 13.9 20.3 15.6 18.6 17.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Device Flag: Low Battery */
export const IconBatteryWarn: React.FC<IconProps> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="7" width="16" height="10" rx="2.2" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.8" />
    <path d="M21 10.5V13.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <rect x="5" y="9.5" width="3.5" height="5" rx="0.8" fill="currentColor" />
  </svg>
);

/** Device Flag: Irregular Heartbeat */
export const IconIrregularPulse: React.FC<IconProps> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 20s-7.5-4.7-7.5-10.2A4.3 4.3 0 0 1 12 6.8a4.3 4.3 0 0 1 7.5 3C19.5 15.3 12 20 12 20Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
    <path d="M6.5 12.2H9L10.4 9.5L12 14.5L13.4 11.2L14.8 12.2H17.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Device Flag: Screen Glare */
export const IconGlareSun: React.FC<IconProps> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" />
    <path d="M12 3V5.5M12 18.5V21M3 12H5.5M18.5 12H21M5.6 5.6L7.4 7.4M16.6 16.6L18.4 18.4M18.4 5.6L16.6 7.4M7.4 16.6L5.6 18.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Device Flag: Duplicate Photo Hash */
export const IconDuplicateLens: React.FC<IconProps> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="4" width="11" height="11" rx="2.2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.7" />
    <rect x="9" y="9" width="11" height="11" rx="2.2" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.7" />
  </svg>
);

/** Pulse Oximeter Device Icon — fingertip clamp + SpO2 wave */
export const IconOxPulse: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="5" y="4" width="14" height="16" rx="4" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.7" />
    <rect x="8" y="7" width="8" height="6" rx="1.4" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.4" />
    <path d="M9 10H10.5L11.5 8.2L12.7 11.8L13.8 10H15" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="12" cy="16.5" r="1.4" fill="currentColor" />
  </svg>
);

/** Weighing Scale Device Icon — platform + zero/tare dial */
export const IconScaleTare: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="4" width="17" height="16" rx="3.5" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.7" />
    <rect x="8" y="6.8" width="8" height="4.2" rx="1.2" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.4" />
    <path d="M12 8.2L13.2 9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M7.5 16H16.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" opacity="0.5" />
  </svg>
);
