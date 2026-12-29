import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProtectedRoute from '../../components/auth/ProtectedRoute';
import { ThemeProvider } from '../../context/ThemeContext';
import { takeDestination } from '../../utils/signInDestination';
import AuthCallback from '../AuthCallback';
import Login from '../Login';

const mockLogin = jest.fn();
let mockUser: { id: string; role: string } | null;
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, isLoading: false, login: mockLogin }),
}));
jest.mock('../../components/common/Navbar', () => () => null);
jest.mock('../../components/constants/apiRoutes', () => ({
  AUTH_ROUTES: { SIGNUP: '/api/auth/signup' },
}));

function visit(path: string) {
  return render(
    <StrictMode>
      <ThemeProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/auth/success" element={<AuthCallback />} />
            <Route element={<ProtectedRoute requireAdmin />}>
              <Route path="/admin" element={<p>Admin portal</p>} />
            </Route>
            <Route path="/dashboard" element={<p>Dashboard</p>} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </StrictMode>
  );
}

afterEach(() => {
  delete window.AcceptThis;
  sessionStorage.clear();
  document.cookie = 'theme=; max-age=0; path=/';
});

it.each([
  ['/admin', 'admin', 'Admin portal'],
  ['/admin/', 'admin', 'Admin portal'],
  ['/admin/', 'guest', 'Dashboard'],
])('checks the signed-in role on return to %s as %s after withdrawal', async (path, role, page) => {
  mockUser = null;
  const state = {
    status: 'saved' as const,
    choices: { functional: true, analytics: true },
    expiresAt: Date.now() + 86400000,
  };
  const openPreferences = jest.fn();
  window.AcceptThis = { getState: () => state, openPreferences };
  const login = visit(path);
  fireEvent.click(await screen.findByRole('button', { name: 'Cookie choices' }));
  expect(openPreferences).toHaveBeenCalledTimes(1);
  expect(mockLogin).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect(mockLogin).toHaveBeenCalledTimes(1);
  state.choices = { functional: false, analytics: false };
  act(() => {
    window.dispatchEvent(new CustomEvent('acceptthis:change', { detail: state }));
  });
  login.unmount();

  // A full page load follows the external sign-in round trip.
  mockUser = { id: 'synthetic', role };
  visit('/auth/success');
  expect(await screen.findByText(page)).toBeVisible();
  expect(takeDestination()).toBe('/dashboard');
});
