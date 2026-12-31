import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Profile from '../Profile';

jest.mock(
  '../../layouts/DashboardLayout',
  () =>
    function TestLayout({ children }: { children: ReactNode }) {
      return <main>{children}</main>;
    }
);
jest.mock('../../services/api', () => ({ profileApi: {} }));
const mockRefresh = jest.fn().mockResolvedValue(true);
const mockUser = {
  id: 'example',
  name: 'Example',
  email: 'member@example.com',
  role: 'user',
  planId: 'free',
  policyReview: 'required',
};
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, refreshProfile: mockRefresh }),
}));

it('allows a recent profile on mount but forces a new read on retry', async () => {
  mockRefresh.mockResolvedValueOnce(false);
  render(<MemoryRouter><Profile /></MemoryRouter>);
  fireEvent.click(await screen.findByText('Try again'));
  expect(await screen.findByText('Account policies')).toBeVisible();
  expect(mockRefresh).toHaveBeenNthCalledWith(1, { ifStale: true });
  expect(mockRefresh).toHaveBeenNthCalledWith(2, { ifStale: false });
});

it.each(['user', 'guest'])('shows the hosted contact centre only for members (%s)', async role => {
  mockUser.role = role;
  render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>
  );
  expect(await screen.findByText('Account policies')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute('href', '/terms');
  expect(screen.getByRole('link', { name: 'Privacy Notice' })).toHaveAttribute('target', '_blank');
  expect(screen.getByRole('link', { name: 'Privacy requests' })).toHaveAttribute(
    'href',
    '/privacy#privacy-requests'
  );
  expect(screen.getByRole('button', { name: 'Cookie choices' })).toBeVisible();
  const link = screen.queryByRole('link', { name: /manage contact preferences/i });
  if (role === 'guest') {
    expect(link).toBeNull();
    return;
  }
  // A pending terms review must not block withdrawal or prefill the visitor’s identity.
  expect(link).toHaveAttribute(
    'href',
    'https://acceptthis.co.uk/#preferences/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb'
  );
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});
