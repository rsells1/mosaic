import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'mosaic.theme';
const ThemeContext = createContext({ theme: 'system', resolved: 'light', setTheme: () => {} });

const systemTheme = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';

const readStored = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) || 'system';
  } catch (e) {
    return 'system';
  }
};

export function ThemeProvider({ children }) {
  const initial = readStored();
  const [theme, setThemeValue] = useState(initial);
  const [resolved, setResolved] = useState(initial === 'system' ? systemTheme() : initial);

  useEffect(() => {
    const apply = () => {
      const next = theme === 'system' ? systemTheme() : theme;
      setResolved(next);
      document.documentElement.setAttribute('data-theme', next);
    };
    apply();
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) {
      /* storage unavailable */
    }
    if (theme !== 'system') return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  const setTheme = useCallback((next) => setThemeValue(next), []);
  const value = useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);