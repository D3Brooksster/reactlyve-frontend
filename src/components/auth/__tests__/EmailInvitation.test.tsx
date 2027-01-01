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
const review = { review: true, form: 3, privacy: 5 };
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
  expect(choice).toHaveAccessibleDescription(/Brevo.*may record image loads and link clicks/i);
  expect(screen.getByRole('link', { name: /how email measurement works/i })).toHaveAttribute(
    'href',
    '/cookie-policy'
  );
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

it.each(['Dismiss', 'Close', 'Review email preferences'])(
  'claims a paused reminder review once and closes via %s without a consent request',
  async action => {
    request
      .mockReset()
      .mockResolvedValueOnce(response(200, review))
      .mockResolvedValueOnce(response(200, { status: 'review' }));
    await visit();
    expect(
      screen.getByRole('dialog', { name: /your personalised reminders are paused/i })
    ).toBeVisible();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save my choice' })).toBeNull();
    expect(screen.getByText(/verify your account email in AcceptThis/)).toBeVisible();
    expect(screen.getByText(/Profile under Marketing emails/)).toBeVisible();
    expect(screen.getByRole('link', { name: /Privacy Notice/i })).toHaveAttribute(
      'href',
      '/privacy?v=5'
    );
    const centre = screen.getByRole('link', { name: /Review email preferences/ });
    expect(centre).toHaveAttribute(
      'href',
      'https://acceptthis.co.uk/#preferences/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb'
    );
    expect(centre).toHaveAttribute('target', '_blank');
    expect(centre).toHaveAttribute('rel', 'noopener noreferrer');
    expect(request).toHaveBeenNthCalledWith(
      2,
      endpoint,
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        redirect: 'error',
        body: JSON.stringify({ action: 'review', form: 3, privacy: 5 }),
      })
    );
    await click(
      action === 'Review email preferences' ? centre : screen.getByRole('button', { name: action })
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Dashboard')).toBeVisible();
    expect(request).toHaveBeenCalledTimes(2);
  }
);

it.each([
  [204, null],
  [503, null],
  [200, { status: 'confirmed' }],
  [200, { status: 'review', extra: true }],
] as const)(
  'requires a successful review claim before display (%i, %j)',
  async (status, result) => {
    request
      .mockReset()
      .mockResolvedValueOnce(response(200, review))
      .mockResolvedValueOnce(response(status, result));
    await visit();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Dashboard')).toBeVisible();
  }
);

it('waits for cookie choices and active editors before claiming and rechecks before showing', async () => {
  const widget = document.createElement('div');
  widget.dataset.acceptthis = 'test';
  const banner = document.createElement('section');
  banner.setAttribute('role', 'dialog');
  widget.attachShadow({ mode: 'open' }).append(banner);
  const field = document.createElement('textarea');
  const other = document.createElement('div');
  document.body.append(widget, field, other);
  try {
    request
      .mockReset()
      .mockResolvedValueOnce(response(200, review))
      .mockImplementationOnce(async () => {
        other.setAttribute('aria-modal', 'true');
        return response(200, { status: 'review' });
      });
    await visit();
    expect(request).toHaveBeenCalledTimes(1);
    field.focus();
    await act(async () => banner.remove());
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => field.blur());
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(async () => other.remove());
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    widget.remove();
    field.remove();
    other.remove();
  }
});

it('does not claim an unseen prompt after leaving the sign-in page', async () => {
  request.mockReset().mockResolvedValueOnce(response(200, review));
  const other = document.createElement('dialog');
  other.open = true;
  document.body.append(other);
  try {
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(routes());
    });
    expect(request).toHaveBeenCalledTimes(1);
    view.unmount();
    await act(async () => other.remove());
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    other.remove();
  }
});

it.each([
  [204, null],
  [503, null],
  [200, { ...invitation, label: ' ' }],
  [200, { ...invitation, form: 0 }],
  [200, { ...review, form: -1 }],
  [200, { ...review, privacy: '5' }],
  [200, { ...review, review: false }],
  [200, { ...invitation, review: true }],
] as const)('keeps access open without a valid invitation (%i, %j)', async (status, data) => {
  request.mockReset().mockResolvedValue(response(status, data));
  await visit();
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('Dashboard')).toBeVisible();
});
