import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Signup from '../Signup';

jest.mock('../../layouts/MainLayout', () => ({ children }: { children: ReactNode }) => (
  <div>{children}</div>
));
jest.mock('../../components/constants/apiRoutes', () => ({
  AUTH_ROUTES: { SIGNUP: '/api/auth/signup', AGREEMENTS: '/api/auth/agreements' },
}));

const originalFetch = window.fetch;
const request = jest.fn();
const policies = [
  { kind: 'terms', version: 4 },
  { kind: 'acceptable', version: 2 },
];
const challenge = '3b503e67-55af-400a-ac0b-e78b8cf0d888';
const response = (status: number, content = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => content,
});

beforeEach(() => {
  request.mockReset();
  window.fetch = request;
});

afterEach(() => {
  window.fetch = originalFetch;
});

async function openSignup(onReviewed?: () => Promise<boolean>) {
  // Flush the mocked policy fetch before querying the form.
  await act(async () => {
    render(
      <MemoryRouter>
        <Signup onReviewed={onReviewed} />
      </MemoryRouter>
    );
  });
}

it('shows only the outstanding version to an existing account and refreshes after saving', async () => {
  const onReviewed = jest.fn().mockResolvedValue(true);
  const outstanding = { ...policies[1], emailRequired: true };
  request
    .mockResolvedValueOnce(response(200, { challenge, policies: [outstanding] }))
    .mockResolvedValueOnce(response(200, { success: true }));
  await openSignup(onReviewed);
  const checkbox = await screen.findByRole('checkbox');
  expect(checkbox).toHaveAccessibleName('I agree to the Acceptable Use Policy.');
  expect(checkbox).toHaveAccessibleDescription(/send your account email address to AcceptThis/);
  expect(screen.getByRole('link', { name: /read acceptable use policy/i })).toHaveAttribute(
    'href',
    'https://api.acceptthis.co.uk/p/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb/acceptable?area=*&lang=en&source=2&v=2'
  );
  expect(checkbox).not.toBeChecked();
  expect(screen.getByRole('link', { name: /manage or delete/i })).toHaveAttribute(
    'href',
    '/profile'
  );
  const submit = screen.getByRole('button', { name: 'Accept and continue' });
  expect(submit).toBeDisabled();
  fireEvent.click(checkbox);
  fireEvent.click(submit);
  await waitFor(() => expect(onReviewed).toHaveBeenCalledTimes(1));
  expect(request).toHaveBeenCalledWith(
    '/api/auth/agreements',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        challenge,
        agreements: [{ ...outstanding, agreed: true }],
      }),
    })
  );
});

it('rechecks the account without submitting another receipt after agreement elsewhere', async () => {
  const onReviewed = jest.fn().mockResolvedValue(true);
  request.mockResolvedValueOnce(response(200, { policies: [] }));
  await openSignup(onReviewed);
  await waitFor(() => expect(onReviewed).toHaveBeenCalledTimes(1));
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});

it('requires both explicit choices and submits only the displayed versions for this signup', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, policies }))
    .mockResolvedValueOnce(response(503));
  await openSignup();
  const submit = await screen.findByRole('button', { name: 'Create account' });
  const [terms, acceptable] = screen.getAllByRole('checkbox');
  expect(terms).not.toBeChecked();
  expect(acceptable).not.toBeChecked();
  expect(terms).toHaveAccessibleDescription(/random reference/);
  expect(acceptable).toHaveAccessibleDescription(/random reference/);
  expect(screen.queryByText(/account email/)).toBeNull();
  expect(submit).toBeDisabled();
  expect(screen.getByRole('link', { name: /read terms of use/i })).toHaveAttribute(
    'href',
    'https://api.acceptthis.co.uk/p/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb/terms?area=*&lang=en&source=4&v=4'
  );
  fireEvent.click(terms);
  expect(submit).toBeDisabled();
  fireEvent.click(acceptable);
  expect(submit).toBeEnabled();
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t confirm');
  expect(request).toHaveBeenCalledWith(
    '/api/auth/signup',
    expect.objectContaining({
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify({
        challenge,
        agreements: policies.map(policy => ({ ...policy, agreed: true })),
      }),
    })
  );
  expect(submit).toBeEnabled();
});

it('discloses and returns the email requirement only for the affected policy', async () => {
  const mixed = [{ ...policies[0], emailRequired: true }, policies[1]];
  request
    .mockResolvedValueOnce(response(200, { challenge, policies: mixed }))
    .mockResolvedValueOnce(response(409))
    .mockResolvedValueOnce(response(200, { challenge, policies }));
  await openSignup();
  const [terms, acceptable] = await screen.findAllByRole('checkbox');
  expect(terms).toHaveAccessibleDescription(/send your account email address to AcceptThis/);
  expect(terms).toHaveAccessibleDescription(/customer reference specific to Reactlyve/);
  expect(terms).toHaveAccessibleDescription(/does not sign you up for marketing/);
  expect(acceptable).toHaveAccessibleDescription(/random reference/);
  expect(screen.getAllByText(/account email/)).toHaveLength(1);
  fireEvent.click(terms);
  fireEvent.click(acceptable);
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  const reload = await screen.findByRole('button', { name: 'Reload policies' });
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
    challenge,
    agreements: [
      { kind: 'terms', version: 4, emailRequired: true, agreed: true },
      { kind: 'acceptable', version: 2, agreed: true },
    ],
  });
  fireEvent.click(reload);
  const refreshed = await screen.findAllByRole('checkbox');
  for (const checkbox of refreshed) {
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toHaveAccessibleDescription(/random reference/);
  }
  expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled();
});

it.each([{ emailRequired: 'true' }, { email: 'someone@example.com' }])(
  'rejects unexpected policy data instead of forwarding it on signup (%o)',
  async extra => {
    const invalid = { ...policies[0], ...extra };
    request.mockResolvedValueOnce(response(200, { challenge, policies: [invalid] }));
    await openSignup();
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t load/);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  }
);

it('clears earlier agreement if a version changes, including for a terms-only signup', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, policies: policies.slice(0, 1) }))
    .mockResolvedValueOnce(response(409))
    .mockResolvedValueOnce(response(200, { challenge, policies: [{ kind: 'terms', version: 5 }] }));
  await openSignup();
  fireEvent.click(await screen.findByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reload policies' }));
  expect(await screen.findByRole('checkbox')).not.toBeChecked();
  expect(screen.getByRole('link', { name: /version 5/i })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled();
});

it('never creates an account for expired or unavailable policies', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, policies: [] }))
    .mockResolvedValueOnce(response(401));
  await openSignup();
  fireEvent.click(await screen.findByRole('button', { name: 'Reload policies' }));
  expect(await screen.findByRole('link', { name: 'Sign in again' })).toHaveAttribute(
    'href',
    '/login'
  );
  expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
});

it('can cancel without agreeing or submitting any receipts', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, policies }))
    .mockResolvedValueOnce(response(401));
  await openSignup();
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel signup' }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      '/api/auth/signup',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ challenge }),
      })
    )
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('expired');
  expect(request).toHaveBeenCalledTimes(2);
});
