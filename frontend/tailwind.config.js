/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        zinc: {
          50: '#1E1B3A',
          100: '#2A2750',
          200: '#3B3868',
          300: '#55527F',
          400: '#6B6894',
          500: '#8582AB',
          600: '#A9A6CA',
          700: '#D3D1E8',
          800: '#E6E4F3',
          900: '#F3F2FB',
          950: '#FAFAFF',
        },
        emerald: {
          400: '#059669',
          300: '#10B981',
        },
        rose: {
          400: '#E11D48',
          300: '#F43F5E',
        },
        amber: {
          400: '#B45309',
          300: '#D97706',
        },
        sky: {
          400: '#4F46E5',
          300: '#6366F1',
          500: '#6366F1',
        },
        ink: {
          DEFAULT: '#1E1B3A',
          strong: '#2A2750',
          muted: '#71717A',
          subtle: '#52525B',
        },
        paper: {
          DEFAULT: '#FAFAFA',
          surface: '#FFFFFF',
          sunken: '#F4F4F5',
        },
        line: {
          DEFAULT: '#E4E4E7',
          soft: '#F4F4F5',
          strong: '#D4D4D8',
        },
        success: {
          bg: '#ECFDF5',
          text: '#065F46',
          border: '#A7F3D0',
          DEFAULT: '#059669',
        },
        warning: {
          bg: '#FFFBEB',
          text: '#92400E',
          border: '#FDE68A',
          DEFAULT: '#D97706',
        },
        danger: {
          bg: '#FEF2F2',
          text: '#991B1B',
          border: '#FECACA',
          DEFAULT: '#DC2626',
        },
        info: {
          bg: '#EFF6FF',
          text: '#1E40AF',
          border: '#BFDBFE',
          DEFAULT: '#2563EB',
        },
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(0 0 0 / 0.04), 0 1px 3px -1px rgb(0 0 0 / 0.05)',
        'card-hover': '0 2px 4px -1px rgb(0 0 0 / 0.06), 0 4px 8px -2px rgb(0 0 0 / 0.05)',
        raised: '0 4px 12px -2px rgb(0 0 0 / 0.10), 0 2px 4px -2px rgb(0 0 0 / 0.06)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-in': {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.18s ease-out',
        'slide-in': 'slide-in 0.18s ease-out',
        shimmer: 'shimmer 1.4s linear infinite',
      },
    },
  },
  plugins: [],
};
