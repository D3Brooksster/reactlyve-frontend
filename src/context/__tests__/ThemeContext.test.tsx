import React from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../ThemeContext';

beforeEach(() => {
  window.matchMedia = jest.fn().mockReturnValue({
    matches: false,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  });
});

afterEach(() => {
  delete window.AcceptThis;
  document.cookie = 'theme=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  document.body.className = '';
  jest.restoreAllMocks();
});

function setFunctional(
  functional: boolean,
  status: 'saved' | 'pending' | 'changed' | 'unavailable' = 'saved',
  expiresAt = Date.now() + 3_600_000
) {
  const event = window.AcceptThis ? 'acceptthis:change' : 'acceptthis:ready';
  const state = { status, choices: { functional }, expiresAt };
  window.AcceptThis = { getState: () => state, openPreferences: jest.fn() };
  act(() => {
    window.dispatchEvent(new CustomEvent(event, { detail: state }));
  });
}

function TestComponent() {
  const { theme, toggleTheme } = useTheme();
  return <button onClick={toggleTheme}>Theme: {theme}</button>;
}

describe('ThemeProvider', () => {
  it('refreshes the five-minute expiry on a permitted load and toggle only', () => {
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
    const writes = jest.spyOn(document, 'cookie', 'set');
    setFunctional(true);
    const { getByRole } = render(<ThemeProvider><TestComponent /></ThemeProvider>);
    expect(writes).toHaveBeenLastCalledWith(
      `theme=light; expires=${new Date(now + 300_000).toUTCString()}; path=/; SameSite=Lax`
    );
    clock.mockReturnValue(now + 60_000);
    fireEvent.click(getByRole('button'));
    expect(writes).toHaveBeenLastCalledWith(
      `theme=dark; expires=${new Date(now + 360_000).toUTCString()}; path=/; SameSite=Lax`
    );
    setFunctional(false);
    expect(document.cookie).not.toContain('theme=');
    writes.mockClear();
    fireEvent.click(getByRole('button'));
    expect(document.body).toHaveClass('light');
    expect(writes).not.toHaveBeenCalled();
    setFunctional(true);
    expect(document.cookie).toContain('theme=light');
  });

  it('never extends the theme past consent expiry, even before the SDK timer fires', () => {
    const expiry = Date.now() + 60_000;
    const writes = jest.spyOn(document, 'cookie', 'set');
    setFunctional(true, 'saved', expiry);
    const { getByRole } = render(<ThemeProvider><TestComponent /></ThemeProvider>);
    expect(writes).toHaveBeenLastCalledWith(
      `theme=light; expires=${new Date(expiry).toUTCString()}; path=/; SameSite=Lax`
    );
    jest.spyOn(Date, 'now').mockReturnValue(expiry);
    fireEvent.click(getByRole('button'));
    expect(document.body).toHaveClass('dark');
    expect(document.cookie).not.toContain('theme=');
  });

  it('keeps changes temporary if the SDK fails or a saved grant lacks an expiry', () => {
    document.cookie = 'theme=dark';
    window.AcceptThis = {
      getState() { throw new Error('Consent unavailable'); },
      openPreferences: jest.fn(),
    };
    const { getByRole } = render(<ThemeProvider><TestComponent /></ThemeProvider>);
    expect(document.body).toHaveClass('light');
    window.AcceptThis.getState = () => ({ status: 'saved', choices: { functional: true } });
    fireEvent.click(getByRole('button'));
    expect(document.body).toHaveClass('dark');
    expect(document.cookie).not.toContain('theme=');
  });

  it('applies the stored dark theme when consent has already been granted', () => {
    setFunctional(true);
    document.cookie = 'theme=dark';
    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );
    expect(document.body.classList.contains('dark')).toBe(true);
  });

  it('ignores the cookie until the embed confirms a saved choice', () => {
    document.cookie = 'theme=dark';
    const reads = jest.spyOn(document, 'cookie', 'get');
    render(<ThemeProvider><TestComponent /></ThemeProvider>);
    expect(document.body).toHaveClass('light');
    expect(reads).not.toHaveBeenCalled();
    setFunctional(true);
    expect(reads).toHaveBeenCalled();
    expect(document.body).toHaveClass('dark');
    setFunctional(true, 'changed');
    expect(document.cookie).not.toContain('theme=');
  });

  it('keeps the toggle usable without persistence and clears only the theme on withdrawal', () => {
    document.cookie = 'token=example';
    const { getByRole } = render(<ThemeProvider><TestComponent /></ThemeProvider>);
    fireEvent.click(getByRole('button'));
    expect(document.body).toHaveClass('dark');
    expect(document.cookie).not.toContain('theme=');
    setFunctional(false, 'pending');
    setFunctional(false);
    expect(document.cookie).not.toContain('theme=');
    setFunctional(true);
    expect(document.cookie).toContain('theme=dark');
    fireEvent.click(getByRole('button'));
    expect(document.cookie).toContain('theme=light');
    setFunctional(false);
    fireEvent.click(getByRole('button'));
    expect(document.body).toHaveClass('dark');
    expect(document.cookie).not.toContain('theme=');
    expect(document.cookie).toContain('token=example');
    document.cookie = 'token=; max-age=0; path=/';
  });

  it('ignores malformed theme data on a permitted load', () => {
    document.cookie = 'theme=%zz; path=/';
    setFunctional(true);
    render(<ThemeProvider><TestComponent /></ThemeProvider>);
    expect(document.body).toHaveClass('light');
    expect(document.cookie).toContain('theme=light');
  });

  it('discards a pre-migration theme when there is no current consent', () => {
    document.cookie = 'theme=dark';
    setFunctional(false, 'pending');
    render(<ThemeProvider><TestComponent /></ThemeProvider>);
    expect(document.body).toHaveClass('light');
    expect(document.cookie).not.toContain('theme=');
  });

  it('toggles theme classes when toggleTheme is called', () => {
    document.cookie = 'theme=light';
    const { getByRole } = render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>
    );
    const button = getByRole('button');
    expect(document.body.classList.contains('light')).toBe(true);
    fireEvent.click(button);
    expect(document.body.classList.contains('dark')).toBe(true);
  });

  it('defaults to system dark theme when no preference is stored', () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockReturnValue({
        matches: true,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      }),
    });

    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );

    expect(document.body.classList.contains('dark')).toBe(true);
  });

  it('updates when system theme changes without stored preference', () => {
    let matches = false;
    const listeners: Array<(e: MediaQueryListEvent) => void> = [];

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockReturnValue({
        get matches() {
          return matches;
        },
        addEventListener: jest.fn((_event, cb) => listeners.push(cb)),
        removeEventListener: jest.fn(),
      }),
    });

    render(
      <ThemeProvider>
        <div>content</div>
      </ThemeProvider>
    );

    expect(document.body.classList.contains('light')).toBe(true);

    matches = true;
    act(() => {
      listeners.forEach(cb => cb({ matches } as MediaQueryListEvent));
    });

    expect(document.body.classList.contains('dark')).toBe(true);
  });

});
