import React from 'react';
import { render, screen } from '@testing-library/react';
import PrivacyPolicyPage from '../Privacy';

jest.mock('../../layouts/MainLayout', () => ({ children }: { children: React.ReactNode }) => <div>{children}</div>);

describe('PrivacyPolicyPage', () => {
  it('renders privacy policy heading', () => {
    render(<PrivacyPolicyPage />);
    expect(screen.getByRole('heading', { name: /privacy policy/i, level: 1 })).toBeInTheDocument();
  });

  it('identifies the consent provider and links to the cookie policy', () => {
    render(<PrivacyPolicyPage />);
    expect(screen.getByText(/AcceptThis shows the cookie banner/)).toBeInTheDocument();
    expect(screen.getByText('Cookie settings').parentElement).toHaveTextContent(
      /if you allow functional cookies/i,
    );
    expect(screen.getByRole('link', { name: 'Cookie Policy' })).toHaveAttribute(
      'href',
      '/cookie-policy',
    );
  });

  it('distinguishes optional policy confirmations from cookie and recording consent', () => {
    render(<PrivacyPolicyPage />);
    const notice = screen.getByText(/AcceptThis records the policy/);
    expect(notice).toHaveTextContent(/version and a receipt ID/);
    expect(notice).toHaveTextContent(/separate from your cookie choices and permission to record/);
  });
});
