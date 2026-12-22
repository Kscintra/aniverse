/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#07070d',
        panel: '#10101c',
        panel2: '#171728',
        line: 'rgba(255,255,255,0.08)',
        neon: '#a855f7',
        neon2: '#38bdf8',
        mut: '#9ca3af',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(168,85,247,0.45)',
        card: '0 10px 30px rgba(0,0,0,0.55)',
      },
      animation: {
        fadeUp: 'fadeUp .5s ease both',
        shimmer: 'shimmer 1.4s linear infinite',
        pop: 'pop .25s ease both',
      },
      keyframes: {
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          from: { backgroundPosition: '-400px 0' },
          to: { backgroundPosition: '400px 0' },
        },
        pop: {
          from: { opacity: '0', transform: 'scale(.96)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
      },
    },
  },
  plugins: [],
};
