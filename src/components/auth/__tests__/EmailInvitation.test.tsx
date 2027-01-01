import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthCallback from '../../../pages/AuthCallback';
import { rememberDestination } from '../../../utils/signInDestination';
import ProtectedRoute from '../ProtectedRoute';

jest.mock('../../../components/constants/apiRoutes', () => ({ API_BASE_URL: '/api' }));
jest.mock('../../../pages/Signup', () => () => <p>Review policies</p>);
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, isLoading: false }),
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const originalFetch = window.fetch;
const request = jest.fn();
const endpoint = '/api/auth/email-invitation';
const member = { id: 'member', googleId: 'google-member', role: 'guest', policyReview: 'current' };
let mockUser = { ...member, blocked: false };
const invitation = {
  form: 7,
  privacy: 5,
  label: 'Email me up to two reminders in 30 days based on my activity.',
  days: 90,
};
const response = (status: number, body: unknown) => ({ status, json: async () => body });

beforeEach(() => {
  mockUser = { ...member, blocked: false };
  request.mockReset().mockResolvedValueOnce(response(200, invitation));
  window.fetch = request;
});

afterEach(() => {
  sessionStorage.clear();
  window.fetch = originalFetch;
});

function routes(reload = false) {
  const start = reload ? { pathname: '/dashboard', state: { afterSignIn: true } } : '/auth/success';
  return (
    <StrictMode>
      <MemoryRouter initialEntries={[start]}>
        <Routes>
          <Route path="/auth/success" element={<AuthCallback />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<p>Dashboard</p>} />
            <Route path="/create" element={<p>Editor</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </StrictMode>
  );
}

async function visit(reload = false) {
  await act(async () => {
    render(routes(reload));
  });
}

async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
  });
}

it('checks the signed-in free Google account after policy review, keeping the intended route', async () => {
  mockUser.policyReview = 'required';
  rememberDestination('/create?idea=birthday-1');
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(routes());
  });
  expect(screen.getByText('Review policies')).toBeVisible();
  expect(request).not.toHaveBeenCalled();
  mockUser.policyReview = 'current';
  await act(async () => view.rerender(routes()));
  expect(screen.getByText('Editor')).toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(
    endpoint,
    expect.objectContaining({
      credentials: 'include',
      cache: 'no-store',
      redirect: 'error',
    })
  );
  const choice = screen.getByRole('checkbox', { name: invitation.label });
  expect(choice).not.toBeChecked();
  expect(choice).toHaveAccessibleDescription(/a week after you receive your first video reaction/i);
  expect(choice).toHaveAccessibleDescription(/expires after 90 days/i);
  expect(screen.getByRole('button', { name: 'Save my choice' })).toBeDisabled();
  expect(screen.getByRole('link', { name: /privacy notice/i })).toHaveAttribute(
    'href',
    '/privacy?v=5'
  );
});

it.each(['No thanks', 'Close'])(
  'persists only dismissal on %s, even after ticking',
  async label => {
    request.mockResolvedValueOnce(response(200, { status: 'dismissed' }));
    await visit();
    await click(screen.getByRole('checkbox'));
    await click(screen.getByRole('button', { name: label }));
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenLastCalledWith(
      endpoint,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ action: 'dismiss' }),
      })
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Dashboard')).toBeVisible();
  }
);

it.each([
  ['confirmed', /signed up for personalised reminders/i],
  ['requested', /within 15 minutes/i],
  ['unchanged', /existing choices haven’t changed/i],
  ['unknown', /couldn’t confirm/i],
] as const)(
  'submits one explicit versioned reminder decision, handling %s',
  async (status, message) => {
    request.mockResolvedValueOnce(response(200, { status }));
    await visit();
    await click(screen.getByRole('checkbox'));
    expect(request).toHaveBeenCalledTimes(1);
    await click(screen.getByRole('button', { name: 'Save my choice' }));
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
      action: 'subscribe',
      form: 7,
      privacy: 5,
      reminders: true,
    });
    expect(screen.getByRole('status')).toHaveTextContent(message);
    expect(screen.getByRole('link', { name: /manage contact preferences/i })).toHaveAttribute(
      'href',
      'https://acceptthis.co.uk/#preferences/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb'
    );
    await click(screen.getByRole('button', { name: 'Done' }));
    expect(request).toHaveBeenCalledTimes(2);
  }
);

it.each(['blocked', 'anonymous guest', 'reload'])('skips the check for %s', async mode => {
  if (mode === 'blocked') mockUser.blocked = true;
  if (mode === 'anonymous guest') mockUser.googleId = '';
  await visit(mode === 'reload');
  expect(request).not.toHaveBeenCalled();
  expect(screen.getByText('Dashboard')).toBeVisible();
});

it.each([
  [204, null],
  [503, null],
  [200, { ...invitation, label: ' ' }],
  [200, { ...invitation, form: 0 }],
] as const)('keeps access open without a valid invitation (%i, %j)', async (status, data) => {
  request.mockReset().mockResolvedValue(response(status, data));
  await visit();
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('Dashboard')).toBeVisible();
});
