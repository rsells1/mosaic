/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ["class"],
    content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
  	extend: {
  		opacity: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [i, `${i / 100}`])),
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)',
  			chip: '6px',
  			btn: '10px',
  			card: '16px',
  			panel: '24px'
  		},
  		boxShadow: {
  			hover: '0 1px 2px rgba(18,18,24,.06), 0 8px 24px rgba(18,18,24,.06)',
  			overlay: '0 16px 48px rgba(18,18,24,.16)'
  		},
  		colors: {
  			canvas: 'var(--bg)',
  			raised: 'var(--bg-raised)',
  			ink: {
  				DEFAULT: 'var(--ink)',
  				muted: 'var(--ink-muted)'
  			},
  			line: 'var(--line)',
  			brand: {
  				DEFAULT: 'var(--brand)',
  				hover: 'var(--brand-hover)',
  				soft: 'var(--brand-soft)'
  			},
  			link: 'var(--link)',
  			coral: {
  				DEFAULT: 'var(--coral)',
  				soft: 'var(--coral-soft)'
  			},
  			success: 'var(--success)',
  			danger: 'var(--danger)',
  			tint: 'var(--tint)',
  			'tint-strong': 'var(--tint-strong)',
  			veil: 'var(--veil)',
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			},
  			sidebar: {
  				DEFAULT: 'hsl(var(--sidebar-background))',
  				foreground: 'hsl(var(--sidebar-foreground))',
  				primary: 'hsl(var(--sidebar-primary))',
  				'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
  				accent: 'hsl(var(--sidebar-accent))',
  				'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
  				border: 'hsl(var(--sidebar-border))',
  				ring: 'hsl(var(--sidebar-ring))'
  			}
  		},
  		fontFamily: {
  			sans: ['"Inter Tight"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
  			heading: ['"Inter Tight"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
  			body: ['"Inter Tight"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
  			display: ['"Inter Tight"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
  			serif: ['"Instrument Serif"', 'Georgia', 'serif'],
  			mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace']
  		},
  		keyframes: {
  			'accordion-down': {
  				from: { height: '0' },
  				to: { height: 'var(--radix-accordion-content-height)' }
  			},
  			'accordion-up': {
  				from: { height: 'var(--radix-accordion-content-height)' },
  				to: { height: '0' }
  			},
  			'fade-up': {
  				from: { opacity: '0', transform: 'translateY(8px)' },
  				to: { opacity: '1', transform: 'translateY(0)' }
  			},
  			'fade-in': {
  				from: { opacity: '0' },
  				to: { opacity: '1' }
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out',
  			'fade-up': 'fade-up 0.4s cubic-bezier(0.16, 1, 0.3, 1) both',
  			'fade-in': 'fade-in 0.3s ease-out both'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}
