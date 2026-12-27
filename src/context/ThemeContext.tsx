import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useFunctionalConsent } from '../hooks/useFunctionalConsent';
import { deleteCookie, getCookie, setCookieUntil } from '../utils/cookies';

type Theme = 'light' | 'dark';
const themeLifetimeMs = 5 * 60 * 1000;

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const functionalUntil = useFunctionalConsent();
  const [systemTheme, setSystemTheme] = useState<Theme>(() =>
    window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  );
  const [selection, setSelection] = useState<Theme | null>(null);
  const stored = useMemo(() => {
    if (!functionalUntil) return null;
    const value = getCookie('theme');
    return value === 'dark' || value === 'light' ? value : null;
  }, [functionalUntil]);
  const theme = selection ?? stored ?? systemTheme;

  useLayoutEffect(() => {
    document.body.classList.remove('light', 'dark');
    document.body.classList.add(theme);
  }, [theme]);

  useEffect(() => {
    if (functionalUntil === null) deleteCookie('theme');
  }, [functionalUntil]);

  useEffect(() => {
    if (functionalUntil) {
      setCookieUntil('theme', theme, Math.min(Date.now() + themeLifetimeMs, functionalUntil));
    }
  }, [functionalUntil, theme]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
    } else {
      mediaQuery.addListener(handleChange);
    }

    return () => {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleChange);
      } else {
        mediaQuery.removeListener(handleChange);
      }
    };
  }, []);

  const toggleTheme = () => {
    setSelection(theme === 'light' ? 'dark' : 'light');
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
