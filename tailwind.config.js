/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { ink: '#0B1120', panel: '#131C31', line: '#22304D', accent: '#34D399', warm: '#F59E0B' },
    },
  },
  plugins: [],
};
