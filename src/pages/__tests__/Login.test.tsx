import { type ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { takeDestination } from '../../utils/signInDestination';
import Login from '../Login';

const mockLogin = jest.fn();
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: null, isLoading: false, login: mockLogin }),
}));
jest.mock('../../components/constants/apiRoutes', () => ({
  AUTH_ROUTES: { SIGNUP: '/api/auth/signup' },
}));
jest.mock('../../layouts/MainLayout', () => ({ children }: { children: ReactNode }) => (
  <main>{children}</main>
));

const originalFetch = window.fetch;
const request = jest.fn();
const policies = [
  { kind: 'terms', version: 4, emailRequired: true },
  { kind: 'acceptable', version: 2, emailRequired: true },
];
const details = { challenge: 'signup-challenge', policies };
const attempt = '3abc'.repeat(8);
const response = (status: number, data = {}) => ({
  status,
  ok: status === 200,
  json: async () => data,
});

beforeEach(() => {
  window.fetch = request.mockReset();
  render(
    <MemoryRouter initialEntries={['/login?redirect=/pricing/request/creator']}>
      <Login />
    </MemoryRouter>
  );
});

afterEach(() => {
  window.fetch = originalFetch;
  sessionStorage.clear();
});

it('offers sign-in without pre-acceptance or a dependency on the policy service', () => {
  const google = screen.getByRole('button', { name: 'Sign in with Google' });
  const privacy = screen.getByRole('link', { name: 'Privacy Notice' });
  expect(privacy).toHaveAttribute('href', '/privacy');
  expect(privacy).toHaveAttribute('target', '_blank');
  expect(privacy.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByText(/18 or older/)).toBeVisible();
  expect(screen.queryByRole('checkbox')).toBeNull();
  fireEvent.click(google);
  expect(mockLogin).toHaveBeenCalledWith();
  expect(request).not.toHaveBeenCalled();
  expect(takeDestination()).toBe('/pricing/request/creator');
});

it('prepares both displayed versions once by keyboard and preserves progress when opening links', async () => {
  request
    .mockResolvedValueOnce(response(200, details))
    .mockResolvedValueOnce(response(200, { success: true, attempt }));
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  const google = await screen.findByRole('button', { name: 'Sign up with Google' });
  expect(google).toBeDisabled();
  expect(screen.getByText(/18 or older/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Privacy Notice' })).toHaveAttribute('href', '/privacy');
  const [terms, acceptable] = screen.getAllByRole('checkbox');
  expect(terms).not.toBeChecked();
  expect(acceptable).not.toBeChecked();
  expect(terms).toHaveAccessibleName('I agree to the Terms of Use.');
  expect(acceptable).toHaveAccessibleName('I agree to the Acceptable Use Policy.');
  expect(request).toHaveBeenCalledWith(
    '/api/auth/signup/prepare',
    expect.objectContaining({ credentials: 'include', cache: 'no-store' })
  );
  terms.focus();
  await user.keyboard(' ');
  await user.tab();
  const link = screen.getByRole('link', { name: /read terms of use/i });
  expect(link).toHaveFocus();
  expect(link).toHaveAttribute('href', '/terms?v=4');
  expect(link).toHaveAttribute('target', '_blank');
  await user.keyboard('{Enter}');
  expect(terms).toBeChecked();
  const second = screen.getByRole('link', { name: /read acceptable use policy/i });
  expect(second).toHaveAttribute('href', '/acceptable-use?v=2');
  await user.click(second);
  expect(acceptable).not.toBeChecked();
  expect(google).toBeDisabled();
  expect(mockLogin).not.toHaveBeenCalled();
  acceptable.focus();
  await user.keyboard(' ');
  await user.tab();
  await user.tab();
  expect(google).toHaveFocus();
  await user.keyboard('{Enter}');
  await waitFor(() => expect(mockLogin).toHaveBeenCalledWith(attempt));
  expect(request).toHaveBeenCalledTimes(2);
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
    challenge: details.challenge,
    agreements: policies.map(policy => ({ ...policy, agreed: true })),
  });
  expect(takeDestination()).toBe('/pricing/request/creator');
});

it('blocks stale decisions and requires a fresh review before starting Google', async () => {
  request
    .mockResolvedValueOnce(response(200, details))
    .mockResolvedValueOnce(response(409))
    .mockResolvedValueOnce(
      response(200, { ...details, policies: [{ ...policies[0], version: 5 }, policies[1]] })
    );
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  for (const box of await screen.findAllByRole('checkbox')) fireEvent.click(box);
  fireEvent.click(screen.getByRole('button', { name: 'Sign up with Google' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reload policies' }));
  expect(await screen.findByRole('link', { name: /version 5/i })).toHaveAttribute(
    'href',
    '/terms?v=5'
  );
  for (const box of screen.getAllByRole('checkbox')) expect(box).not.toBeChecked();
  expect(mockLogin).not.toHaveBeenCalled();
});

it('cannot carry a cancelled approval into combined Google sign-in', async () => {
  let resolve: (value: ReturnType<typeof response>) => void;
  request.mockResolvedValueOnce(response(200, details)).mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  for (const box of await screen.findAllByRole('checkbox')) fireEvent.click(box);
  fireEvent.click(screen.getByRole('button', { name: 'Sign up with Google' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await act(async () => resolve(response(200, { success: true, attempt })));
  expect(mockLogin).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect(mockLogin).toHaveBeenCalledWith();
});

it('leaves ordinary sign-in available when preparation fails', async () => {
  request.mockResolvedValueOnce(response(503));
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t load/);
  expect(screen.queryByRole('button', { name: 'Sign up with Google' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
  expect(mockLogin).not.toHaveBeenCalled();
});
