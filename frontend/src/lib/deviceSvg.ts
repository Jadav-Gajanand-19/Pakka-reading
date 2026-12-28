import type { DeviceType } from '../types';

function escapeXml(raw: string | number | undefined): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface DeviceSvgOptions {
  deviceType: DeviceType;
  deviceId: string;
  primary: string | number;
  secondary?: string | number;
  unit: string;
  accent: string;
  roleLabel: string;
}

/**
 * Generates crisp, XML-escaped LCD screen preview SVG data URLs for all
 * non-BP medical modalities in Buddy Check, mirroring the BP monitor previews.
 */
export function generateDeviceLcdSvg(opts: DeviceSvgOptions): string {
  const deviceType = opts.deviceType;
  const deviceId = escapeXml(opts.deviceId);
  const primary = escapeXml(opts.primary);
  const secondary = escapeXml(opts.secondary ?? 72);
  const unit = escapeXml(opts.unit);
  const accent = /^#[0-9a-fA-F]{3,8}$/.test(opts.accent) ? opts.accent : '#0891b2';
  const roleLabel = escapeXml(opts.roleLabel);

  const displayName =
    deviceType === 'glucometer'
      ? 'GLUCO-CHECK'
      : deviceType === 'hemoglobin_meter'
        ? 'HB-ANALYZER'
        : deviceType === 'pulse_oximeter'
          ? 'PULSE-OX'
          : deviceType === 'weighing_scale'
            ? 'CARE-SCALE'
            : 'BP-MONITOR';

  const lcdBg = deviceType === 'pulse_oximeter' ? '#0b1929' : '#dcebd5';
  const lcdInk = deviceType === 'pulse_oximeter' ? '#38bdf8' : '#162417';
  const lcdSub = deviceType === 'pulse_oximeter' ? '#94a3b8' : '#354b34';

  const secondaryRow =
    deviceType === 'pulse_oximeter'
      ? `<text x="195" y="198" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${lcdSub}">PR / MIN</text>
         <text x="195" y="222" text-anchor="middle" font-family="monospace" font-size="22" font-weight="800" fill="#34d399">${secondary}</text>`
      : `<text x="195" y="210" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${lcdSub}">${unit}</text>`;

  const footerDetail =
    deviceType === 'glucometer'
      ? `<rect x="174" y="266" width="42" height="24" rx="4" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>
         <rect x="174" y="284" width="42" height="6" rx="2" fill="#f59e0b"/>`
      : deviceType === 'hemoglobin_meter'
        ? `<rect x="135" y="266" width="120" height="18" rx="6" fill="${accent}" opacity="0.85"/>
           <text x="195" y="279" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9" font-weight="800" fill="#ffffff">CUVETTE SLOT</text>`
        : deviceType === 'pulse_oximeter'
          ? `<circle cx="195" cy="276" r="11" fill="#ef4444" opacity="0.85"/>
             <circle cx="195" cy="276" r="5" fill="#fecaca"/>`
          : `<text x="195" y="280" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="800" fill="#475569" letter-spacing="1.5">ZERO · TARE OK</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 300">
    <defs>
      <linearGradient id="bodyGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="100%" stop-color="#e2e8f0"/>
      </linearGradient>
    </defs>
    <rect x="20" y="10" width="350" height="280" rx="28" fill="url(#bodyGrad)" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="44" y="26" width="302" height="22" rx="11" fill="${accent}"/>
    <text x="60" y="41" font-family="system-ui, sans-serif" font-size="10" font-weight="800" fill="#ffffff" letter-spacing="0.8">${displayName} · ${deviceId}</text>
    <text x="330" y="41" text-anchor="end" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="#e0f2fe">${roleLabel}</text>
    <rect x="52" y="64" width="286" height="184" rx="16" fill="#0f172a"/>
    <rect x="64" y="76" width="262" height="160" rx="10" fill="${lcdBg}"/>
    <text x="195" y="104" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="${lcdSub}" letter-spacing="1.2">MEASURED VALUE</text>
    <text x="195" y="168" text-anchor="middle" font-family="monospace" font-size="60" font-weight="900" fill="${lcdInk}">${primary}</text>
    ${secondaryRow}
    <path d="M64 76 H178 L112 236 H64 Z" fill="#ffffff" opacity="0.13"/>
    ${footerDetail}
  </svg>`;

  const bytes = new TextEncoder().encode(svg);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}
