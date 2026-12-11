import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        botanical: {
          DEFAULT: '#455B49',
          900: '#35473A',
          800: '#3D5042',
          700: '#455B49',
          600: '#556A57',
        },
        sage: {
          DEFAULT: '#A7B49B',
          deep: '#8C9C80',
          mist: '#E8EBDD',
          veil: '#F1F3E9',
        },
        cream: {
          DEFAULT: '#F8F5EC',
          deep: '#F2EDE1',
        },
        sand: {
          DEFAULT: '#CBBDA8',
          light: '#E5DCCD',
          deep: '#B3A38C',
        },
        terracotta: {
          DEFAULT: '#C48E7B',
          light: '#D9B0A1',
          deep: '#A97361',
        },
        porcelain: '#FFFDFB',
        ink: {
          DEFAULT: '#2C352E',
          soft: '#5A655C',
          muted: '#8D968E',
        },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      borderRadius: {
        '3xl': '1.5rem',
        '4xl': '2rem',
        '5xl': '2.5rem',
        blob: '2.75rem 2.75rem 2.75rem 0.75rem',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(69,91,73,0.04), 0 10px 30px -12px rgba(69,91,73,0.16)',
        lift: '0 2px 4px rgba(69,91,73,0.05), 0 24px 48px -24px rgba(69,91,73,0.28)',
        inset: 'inset 0 1px 0 rgba(255,253,251,0.7)',
        ring: '0 0 0 1px rgba(69,91,73,0.07)',
      },
      opacity: {
        4: '0.04',
        6: '0.06',
        7: '0.07',
        8: '0.08',
        9: '0.09',
        12: '0.12',
        14: '0.14',
        18: '0.18',
        22: '0.22',
        28: '0.28',
        35: '0.35',
        45: '0.45',
        55: '0.55',
        65: '0.65',
        85: '0.85',
        92: '0.92',
        97: '0.97',
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '0.95rem', letterSpacing: '0.04em' }],
      },
      spacing: {
        'safe-top': 'env(safe-area-inset-top, 0px)',
        'safe-bottom': 'env(safe-area-inset-bottom, 0px)',
        18: '4.5rem',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'rise': {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'rise-slow': {
          '0%': { opacity: '0', transform: 'translateY(24px) scale(0.99)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'veil': {
          '0%': { transform: 'scale(1.06)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        'bloom': {
          '0%': { opacity: '0', transform: 'scale(0.9)' },
          '60%': { opacity: '0.9' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'breathe': {
          '0%, 100%': { transform: 'scale(1)', opacity: '0.55' },
          '50%': { transform: 'scale(1.04)', opacity: '0.8' },
        },
        'drift': {
          '0%, 100%': { transform: 'translate3d(0,0,0)' },
          '50%': { transform: 'translate3d(0,-8px,0)' },
        },
        'sheet-up': {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        'fade-backdrop': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        // Screen change: settles in with a soft lift, like a native push.
        'screen-in': {
          '0%': { opacity: '0', transform: 'translateY(14px) scale(0.988)' },
          '60%': { opacity: '1' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        // Sheet dismissal — mirrors the entry so closing never snaps.
        'sheet-down': {
          '0%': { transform: 'translateY(0)' },
          '100%': { transform: 'translateY(100%)' },
        },
        'fade-out': {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        // Staggered card entrance.
        'card-in': {
          '0%': { opacity: '0', transform: 'translateY(18px) scale(0.985)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        // Active tab icon: a small, springy acknowledgement.
        pop: {
          '0%': { transform: 'scale(1)' },
          '45%': { transform: 'scale(1.22)' },
          '100%': { transform: 'scale(1.08)' },
        },
        // Ring draw-in handled by transition, this nudges the centre content.
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.82)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'slide-up-fade': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'glow-pulse': {
          '0%, 100%': { opacity: '0.35', transform: 'scale(1)' },
          '50%': { opacity: '0.7', transform: 'scale(1.06)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 700ms ease-out both',
        'fade-in-fast': 'fade-in 320ms ease-out both',
        rise: 'rise 620ms cubic-bezier(0.22,1,0.36,1) both',
        'rise-slow': 'rise-slow 1100ms cubic-bezier(0.22,1,0.36,1) both',
        veil: 'veil 1600ms cubic-bezier(0.22,1,0.36,1) both',
        bloom: 'bloom 900ms cubic-bezier(0.22,1,0.36,1) both',
        breathe: 'breathe 9s ease-in-out infinite',
        drift: 'drift 7s ease-in-out infinite',
        'sheet-up': 'sheet-up 420ms cubic-bezier(0.16,1,0.3,1) both',
        'sheet-down': 'sheet-down 300ms cubic-bezier(0.4,0,1,1) both',
        'fade-backdrop': 'fade-backdrop 280ms ease-out both',
        'fade-out': 'fade-out 260ms ease-in both',
        shimmer: 'shimmer 2.4s linear infinite',
        'screen-in': 'screen-in 460ms cubic-bezier(0.16,1,0.3,1) both',
        'card-in': 'card-in 620ms cubic-bezier(0.16,1,0.3,1) both',
        pop: 'pop 420ms cubic-bezier(0.34,1.56,0.64,1) both',
        'scale-in': 'scale-in 620ms cubic-bezier(0.16,1,0.3,1) both',
        'slide-up-fade': 'slide-up-fade 560ms cubic-bezier(0.16,1,0.3,1) both',
        'glow-pulse': 'glow-pulse 6s ease-in-out infinite',
      },
      transitionTimingFunction: {
        gentle: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
} satisfies Config
