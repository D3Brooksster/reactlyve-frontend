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

function setFunctional(functional: boolean, status: 'saved' | 'pending' | 'changed' = 'saved') {
  const event = window.AcceptThis ? 'acceptthis:change' : 'acceptthis:ready';
  const state = { status, choices: { functional } };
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
    render(<ThemeProvider><TestComponent /></ThemeProvider>);
    expect(document.body).toHaveClass('light');
    setFunctional(true);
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
