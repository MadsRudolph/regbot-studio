import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // DTU brand palette — sourced from the legacy GUI's upaintsupport colors
        dtu: {
          red:    '#990000',
          blue:   '#2f3eea',
          green:  '#1fd082',
          yellow: '#f6d04d',
          purple: '#79238e',
          navy:   '#030f4f',
          orange: '#fc7634',
          grey:   '#dadada',
        },
        // shadcn-style semantic tokens (CSS vars defined in index.css)
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        muted:      { DEFAULT: 'hsl(var(--muted))',      foreground: 'hsl(var(--muted-foreground))' },
        card:       { DEFAULT: 'hsl(var(--card))',       foreground: 'hsl(var(--card-foreground))' },
        border:                 'hsl(var(--border))',
        input:                  'hsl(var(--input))',
        primary:    { DEFAULT: 'hsl(var(--primary))',    foreground: 'hsl(var(--primary-foreground))' },
        secondary:  { DEFAULT: 'hsl(var(--secondary))',  foreground: 'hsl(var(--secondary-foreground))' },
        accent:     { DEFAULT: 'hsl(var(--accent))',     foreground: 'hsl(var(--accent-foreground))' },
        destructive:{ DEFAULT: 'hsl(var(--destructive))',foreground: 'hsl(var(--destructive-foreground))' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [animate],
};

export default config;
