/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        editor: {
          bg: '#101115',
          surface: '#22242b',
          panel: '#1b1c22',
          border: '#34363f',
          accent: '#8069ef',
          'accent-hover': '#907ff0',
          text: '#f0f0f4',
          'text-muted': '#a8abb9',
          danger: '#fa768c',
          success: '#56d9b0',
          warning: '#efb568',
          'word-hover': 'rgba(99, 102, 241, 0.15)',
          'word-selected': 'rgba(99, 102, 241, 0.3)',
          'word-deleted': 'rgba(239, 68, 68, 0.2)',
          'word-filler': 'rgba(245, 158, 11, 0.25)',
        },
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
