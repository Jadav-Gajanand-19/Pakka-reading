/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F0F9FF',
        brand: {
          50: '#ECFEFF',
          100: '#CFFAFE',
          200: '#A5F3FC',
          300: '#67E8F9',
          400: '#22D3EE',
          500: '#06B6D4',
          600: '#0891B2',
          700: '#0E7490',
          800: '#155E75',
          900: '#164E63',
          950: '#083344',
        },
        clinical: {
          cyan: '#0891B2',
          'cyan-dark': '#0E7490',
          'cyan-light': '#CFFAFE',
          teal: '#0D9488',
          'teal-dark': '#0F766E',
          'teal-light': '#CCFBF1',
          accept: '#059669',
          repeat: '#D97706',
          danger: '#DC2626',
        },
      },
      fontFamily: {
        sans: [
          'Figtree',
          'Noto Sans',
          'Noto Sans Devanagari',
          'Noto Sans Telugu',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'monospace',
        ],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(8, 51, 68, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.8)',
        'glass-lg': '0 20px 50px rgba(8, 51, 68, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
        neumorph: '-6px -6px 18px rgba(255, 255, 255, 0.92), 8px 10px 24px rgba(14, 116, 144, 0.12)',
        glow: '0 0 0 1px rgba(8, 145, 178, 0.2), 0 12px 32px -6px rgba(8, 145, 178, 0.28)',
        'glow-emerald': '0 0 0 1px rgba(5, 150, 105, 0.25), 0 12px 32px -6px rgba(5, 150, 105, 0.30)',
        'glow-amber': '0 0 0 1px rgba(217, 119, 6, 0.25), 0 12px 32px -6px rgba(217, 119, 6, 0.28)',
        'glow-red': '0 0 0 1px rgba(220, 38, 38, 0.3), 0 14px 36px -6px rgba(220, 38, 38, 0.32)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        aurora: {
          '0%, 100%': { transform: 'translate(0, 0) scale(1)' },
          '33%': { transform: 'translate(28px, -18px) scale(1.06)' },
          '66%': { transform: 'translate(-22px, 16px) scale(0.96)' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)', opacity: '0' },
          '15%': { opacity: '1' },
          '85%': { opacity: '1' },
          '100%': { transform: 'translateY(260%)', opacity: '0' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        float: 'float 5s ease-in-out infinite',
        aurora: 'aurora 18s ease-in-out infinite',
        'aurora-slow': 'aurora 24s ease-in-out infinite reverse',
        scan: 'scan 1.6s ease-in-out infinite',
        shimmer: 'shimmer 2.6s linear infinite',
      },
    },
  },
  plugins: [],
};
