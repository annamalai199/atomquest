/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // AtomQuest Brand Colors
        background: '#0B0E14',
        surface: '#151922',
        'surface-2': '#1E2430',
        border: '#2A3142',
        'text-primary': '#F1F3F8',
        'text-muted': '#8B93A7',
        accent: {
          DEFAULT: '#6366F1',
          glow: '#818CF8',
          light: '#A5B4FC',
        },
        success: '#34D399',
        warning: '#FBBF24',
        danger: '#F87171',
        // Legacy primary for backwards compat
        primary: {
          50: '#EEF2FF',
          100: '#E0E7FF',
          200: '#C7D2FE',
          300: '#A5B4FC',
          400: '#818CF8',
          500: '#6366F1',
          600: '#4F46E5',
          700: '#4338CA',
          800: '#3730A3',
          900: '#312E81',
        },
      },
      keyframes: {
        'fade-in-up': {
          '0%': {
            opacity: '0',
            transform: 'translateY(10px)',
          },
          '100%': {
            opacity: '1',
            transform: 'translateY(0)',
          },
        },
        'pulse-ring': {
          '0%': {
            boxShadow: '0 0 0 0 rgba(99, 102, 241, 0.7)',
          },
          '70%': {
            boxShadow: '0 0 0 10px rgba(99, 102, 241, 0)',
          },
          '100%': {
            boxShadow: '0 0 0 0 rgba(99, 102, 241, 0)',
          },
        },
        'glow-pulse': {
          '0%, 100%': {
            opacity: '1',
          },
          '50%': {
            opacity: '0.5',
          },
        },
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.4s ease-out',
        'pulse-ring': 'pulse-ring 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow-pulse': 'glow-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
