import React from 'react';
import { render, screen } from '@testing-library/react';
import CookiePolicyPage from '../CookiePolicy';
        
jest.mock('../../layouts/MainLayout', () => ({ children }: { children: React.ReactNode }) => <div>{children}</div>);

describe('CookiePolicyPage', () => {
  it('renders cookie policy heading', () => {
    render(<CookiePolicyPage />);
    expect(screen.getByRole('heading', { name: /cookie policy/i, level: 1 })).toBeInTheDocument();
  });

  it('explains how functional consent affects theme storage and how to withdraw it', () => {
    render(<CookiePolicyPage />);
    expect(screen.getByText(/if you allow functional cookies/i)).toHaveTextContent(/five minutes/i);
    expect(screen.getByText('Cookie settings').parentElement).toHaveTextContent(
      /delete the theme cookie/i,
    );
  });

  it('distinguishes local consent storage from the receipt sent to AcceptThis', () => {
    render(<CookiePolicyPage />);
    expect(screen.getByText(/AcceptThis uses local storage/)).toHaveTextContent(/13 months/);
    expect(screen.getByText(/records a receipt/)).toHaveTextContent(/withdrawal of consent/);
  });
});
