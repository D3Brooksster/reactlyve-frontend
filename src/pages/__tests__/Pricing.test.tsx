import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Pricing from '../Pricing';

jest.mock(
  '../../layouts/MainLayout',
  () =>
    function TestLayout({ children }: { children: ReactNode }) {
      return <div>{children}</div>;
    }
);
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

it('opens the editor for free and only offers enquiries for proposed options', () => {
  render(
    <MemoryRouter>
      <Pricing />
    </MemoryRouter>
  );
  expect(screen.getByRole('link', { name: 'Start for free' })).toHaveAttribute('href', '/create');
  expect(screen.getByText('9 reactions in total')).toBeInTheDocument();
  expect(screen.getAllByText('Proposed')).toHaveLength(3);
  for (const name of ['Special Occasion', 'Plus', 'Creator']) {
    const link = screen.getByRole('link', { name: 'Enquire by email about ' + name });
    const url = new URL(link.getAttribute('href')!);
    expect(url.protocol).toBe('mailto:');
    expect(url.pathname).toBe('support@reactlyve.com');
    expect(url.searchParams.get('subject')).toContain(name);
  }
});
