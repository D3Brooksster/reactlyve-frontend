import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '../AuthContext';
import { authApi, profileApi } from '../../services/api';
import ProtectedRoute from '../../components/auth/ProtectedRoute';
import Navbar from '../../components/common/Navbar';

jest.mock('../../services/api', () => ({
  authApi: { logout: jest.fn() },
  profileApi: { getProfileMe: jest.fn() },
}));
jest.mock('../../components/constants/apiRoutes', () => ({ API_BASE_URL: 'https://api.example.test' }));
jest.mock('../../components/common/DarkModeToggle', () => () => null);

// Headless UI observes the menu button's size. jsdom doesn't lay out elements.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

function Home() {
  const { user } = useAuth();
  return <p>{user ? 'Still signed in' : 'Signed out'}</p>;
}

it('preserves the active page on failed sign-out and redirects only after a successful retry', async () => {
  (profileApi.getProfileMe as jest.Mock).mockResolvedValue({ data: { id: 'member', name: 'Sam' } });
  (authApi.logout as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
  render(
    <MemoryRouter initialEntries={['/create']}>
      <AuthProvider>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/create" element={<><Navbar /><input aria-label="Draft" /></>} />
          </Route>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<p>Login</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
  fireEvent.change(await screen.findByLabelText('Draft'), { target: { value: 'Unfinished' } });
  fireEvent.click(screen.getByRole('button', { name: 'Account and navigation' }));
  fireEvent.click(await screen.findByText('Sign out'));
  expect(await screen.findByRole('alert')).toHaveTextContent('You may still be signed in');
  expect(screen.getByLabelText('Draft')).toHaveValue('Unfinished');
  expect(authApi.logout).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Retry sign-out' }));
  expect(await screen.findByText('Signed out')).toBeVisible();
  expect(authApi.logout).toHaveBeenCalledTimes(2);
});

it('clears a deleted profile even if its session cleanup fails', async () => {
  (profileApi.getProfileMe as jest.Mock).mockResolvedValue({ data: { id: 'member', name: 'Sam' } });
  (authApi.logout as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  function DeletedAccount() {
    const { user, logout, error } = useAuth();
    if (!user) return <p>{error}</p>;
    return <button onClick={() => logout({ accountDeleted: true })}>Finish deletion</button>;
  }
  render(<AuthProvider><DeletedAccount /></AuthProvider>);
  fireEvent.click(await screen.findByText('Finish deletion'));
  expect(await screen.findByText(/couldn’t confirm that your session cookie was cleared/)).toBeVisible();
});
