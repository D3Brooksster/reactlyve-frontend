import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Footer from '../../components/common/Footer';
import Pricing from '../Pricing';

jest.mock(
  '../../layouts/MainLayout',
  () =>
    function TestLayout({ children }: { children: ReactNode }) {
      return <div>{children}</div>;
    }
);
let mockUser: { id: string; planId: string } | null = null;
const mockRefreshProfile = jest.fn();
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, refreshProfile: mockRefreshProfile }),
}));

beforeEach(() => {
  mockUser = null;
  mockRefreshProfile.mockClear();
});

it('checks for admin changes and links the active monthly plan to usage', () => {
  mockUser = { id: 'sample', planId: 'plus' };
  render(
    <MemoryRouter>
      <Pricing />
    </MemoryRouter>
  );
  expect(mockRefreshProfile).toHaveBeenCalledTimes(1);
  expect(mockRefreshProfile).toHaveBeenCalledWith({ ifStale: true });
  expect(screen.getByText('Your plan').closest('article')).toHaveTextContent('Plus');
  expect(screen.getByRole('link', { name: 'View usage' })).toHaveAttribute('href', '/profile');
});

it('offers a request path and a separate email enquiry for each paid option', () => {
  render(
    <MemoryRouter>
      <Pricing />
    </MemoryRouter>
  );
  expect(mockRefreshProfile).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'Start for free' })).toHaveAttribute('href', '/create');
  expect(screen.getByText('9 reactions in total')).toBeInTheDocument();
  expect(screen.getAllByText('By request')).toHaveLength(3);
  expect(screen.getByRole('link', { name: 'billing@reactlyve.com' })).toHaveAttribute(
    'href',
    'mailto:billing@reactlyve.com'
  );
  for (const name of ['Special Occasion', 'Plus', 'Creator']) {
    const request = name === 'Special Occasion' ? 'Request credit for Special Occasion' : 'Request ' + name;
    expect(screen.getByRole('link', { name: request })).toHaveAttribute(
      'href',
      '/pricing/request/' + name.toLowerCase().replace(' ', '-')
    );
    const link = screen.getByRole('link', { name: 'Enquire by email about ' + name });
    const url = new URL(link.getAttribute('href')!);
    expect(url.protocol).toBe('mailto:');
    expect(url.pathname).toBe('billing@reactlyve.com');
    expect(url.searchParams.get('subject')).toBe('Reactlyve ' + name + ' enquiry');
    expect(url.searchParams.get('body')).toContain(name);
  }
});

it('keeps general support separate from billing in the footer', () => {
  render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>
  );
  expect(screen.getByRole('link', { name: 'Support' })).toHaveAttribute(
    'href',
    'mailto:support@reactlyve.com'
  );
  expect(screen.getByRole('link', { name: 'Billing' })).toHaveAttribute(
    'href',
    'mailto:billing@reactlyve.com'
  );
});
