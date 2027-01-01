import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Signup from '../Signup';

jest.mock(
  '../../layouts/MainLayout',
  () =>
    function MainLayout({ children }: { children: ReactNode }) {
      return <div>{children}</div>;
    }
);
jest.mock('../../components/constants/apiRoutes', () => ({
  AUTH_ROUTES: { SIGNUP: '/api/auth/signup', AGREEMENTS: '/api/auth/agreements' },
}));

const originalFetch = window.fetch;
const request = jest.fn();
const contactRequest = jest.fn();
const replace = jest.fn();
const contactEndpoint = '/api/auth/signup/preferences';
const contactForm = {
  domain: 'reactlyve.com',
  form: 2,
  privacy: 2,
  labels: {
    email: 'Email me news and offers.',
    sms: 'Send me offers by text message.',
    updates: 'Send me product updates by email.',
  },
  days: 0,
};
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
  contactRequest.mockReset().mockResolvedValue(response(409));
  window.fetch = (url, options) =>
    String(url) === contactEndpoint ? contactRequest(url, options) : request(url, options);
});

afterEach(() => {
  window.fetch = originalFetch;
});

async function openSignup(onReviewed?: () => Promise<boolean>) {
  // Flush the mocked policy fetch before querying the form.
  await act(async () => {
    render(
      <MemoryRouter>
        <Signup onReviewed={onReviewed} location={{ replace }} />
      </MemoryRouter>
    );
  });
}

function acceptPolicies() {
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the Terms of Use/i }));
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the Acceptable Use Policy/i }));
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
    '/acceptable-use?v=2'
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
  expect(contactRequest).not.toHaveBeenCalled();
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

it('requires a fresh agreement when policies reload after a failed profile refresh', async () => {
  const onReviewed = jest.fn().mockResolvedValue(false);
  const updated = { kind: 'terms', version: 5, emailRequired: true };
  request
    .mockResolvedValueOnce(response(200, { challenge, policies: [policies[0]] }))
    .mockResolvedValueOnce(response(200, { success: true }))
    .mockResolvedValueOnce(response(200, { challenge: 'next-challenge', policies: [updated] }));
  await openSignup(onReviewed);
  const first = screen.getByRole('checkbox');
  expect(first).toHaveAccessibleDescription(/random reference/);
  fireEvent.click(first);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Accept and continue' }));
  });
  expect(onReviewed).toHaveBeenCalledTimes(1);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Reload policies' }));
  });

  const refreshed = screen.getByRole('checkbox');
  expect(screen.getByRole('link', { name: /version 5/i })).toHaveAttribute('href', '/terms?v=5');
  expect(refreshed).toHaveAccessibleDescription(/send your account email address to AcceptThis/);
  expect(refreshed).not.toBeChecked();
  const submit = screen.getByRole('button', { name: 'Accept and continue' });
  expect(submit).toBeDisabled();
  fireEvent.click(refreshed);
  expect(submit).toBeEnabled();
  expect(request).toHaveBeenCalledTimes(3);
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
    '/terms?v=4'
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

it('sends only the selected options and displayed versions with signup, then explains a pending email', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, policies }))
    .mockResolvedValueOnce(response(200, { success: true, marketing: 'requested' }));
  contactRequest.mockResolvedValueOnce(response(200, contactForm));
  await openSignup();
  const email = screen.getByRole('checkbox', { name: contactForm.labels.email });
  const updates = screen.getByRole('checkbox', { name: contactForm.labels.updates });
  for (const box of [email, updates]) {
    expect(box).not.toBeChecked();
    expect(box).not.toBeRequired();
    expect(box).toHaveAccessibleDescription(/share your account email with AcceptThis/i);
    expect(box).toHaveAccessibleDescription(/may need to confirm by email/i);
  }
  expect(screen.getByRole('link', { name: /privacy notice \(version 2\)/i })).toHaveAttribute(
    'href',
    '/privacy?v=2'
  );
  expect(screen.getByRole('link', { name: /withdraw your choices/i })).toHaveAttribute(
    'href',
    '/privacy#privacy-requests'
  );
  fireEvent.click(screen.getByRole('link', { name: /privacy notice \(version 2\)/i }));
  expect(email).not.toBeChecked();
  expect(updates).not.toBeChecked();
  expect(screen.queryByText(contactForm.labels.sms)).toBeNull();
  expect(contactRequest).toHaveBeenCalledWith(
    contactEndpoint,
    expect.objectContaining({ credentials: 'include', cache: 'no-store', redirect: 'error' })
  );
  const submit = screen.getByRole('button', { name: 'Create account' });
  fireEvent.click(updates);
  expect(submit).toBeDisabled();
  acceptPolicies();
  expect(contactRequest).toHaveBeenCalledTimes(1);
  fireEvent.click(submit);

  expect(await screen.findByRole('button', { name: /continue to reactlyve/i })).toBeEnabled();
  expect(await screen.findByText(/check your inbox/i)).toHaveTextContent(/15 minutes/);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenLastCalledWith(
    '/api/auth/signup',
    expect.objectContaining({ method: 'POST', credentials: 'include' })
  );
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
    challenge,
    agreements: policies.map(policy => ({ ...policy, agreed: true })),
    preferences: {
      form: 2,
      privacy: 2,
      choices: { email: false, sms: false, updates: true },
    },
  });
  expect(contactRequest).toHaveBeenCalledTimes(1);
});

it('offers personalised reminders separately only when the published form includes them', async () => {
  const labels = {
    ...contactForm.labels,
    reminders: 'Email me tips and reminders based on my activity on Reactlyve.',
    profiling: 'General personalisation',
  };
  contactRequest.mockResolvedValueOnce(response(200, { ...contactForm, labels, form: 3 }));
  request
    .mockResolvedValueOnce(response(200, { challenge, policies }))
    .mockResolvedValueOnce(response(200, { success: true, marketing: 'requested' }));
  await openSignup();

  const reminders = screen.getByRole('checkbox', { name: labels.reminders });
  expect(reminders).not.toBeChecked();
  expect(reminders).not.toBeRequired();
  expect(screen.queryByText(labels.profiling)).toBeNull();
  fireEvent.click(reminders);
  expect(screen.getByRole('checkbox', { name: labels.email })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: labels.updates })).not.toBeChecked();
  acceptPolicies();
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await screen.findByText(/check your inbox/i);
  expect(JSON.parse(request.mock.calls[1][1].body).preferences).toEqual({
    form: 3,
    privacy: 2,
    choices: { email: false, sms: false, updates: false, reminders: true, profiling: false },
  });
});

it('does not request an email or submit contact choices when both options are unchecked', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, policies }))
    .mockResolvedValueOnce(response(503));
  contactRequest.mockResolvedValueOnce(response(200, contactForm));
  await openSignup();
  const email = screen.getByRole('checkbox', { name: contactForm.labels.email });
  fireEvent.click(email);
  fireEvent.click(email);
  acceptPolicies();
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t confirm');
  expect(JSON.parse(request.mock.calls[1][1].body)).not.toHaveProperty('preferences');
  expect(contactRequest).toHaveBeenCalledTimes(1);
});

it('continues immediately after a verified opt-in without a second submission or email prompt', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, policies }))
    .mockResolvedValueOnce(response(200, { success: true, marketing: 'confirmed' }));
  contactRequest.mockResolvedValueOnce(response(200, contactForm));
  await openSignup();
  acceptPolicies();
  fireEvent.click(screen.getByRole('checkbox', { name: contactForm.labels.email }));
  const submit = screen.getByRole('button', { name: 'Create account' });
  fireEvent.click(submit);
  expect(submit).toBeDisabled();
  fireEvent.click(submit);
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/auth/success'));
  expect(replace).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/check your inbox/i)).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
  expect(contactRequest).toHaveBeenCalledTimes(1);
});

it.each([
  ['unchanged', /didn’t change your email preferences/i],
  ['unavailable', /couldn’t verify whether your email choices were saved/i],
  [undefined, /couldn’t verify whether your email choices were saved/i],
] as const)('keeps the new account usable when marketing is %s', async (marketing, message) => {
  request
    .mockResolvedValueOnce(response(200, { challenge, policies }))
    .mockResolvedValueOnce(response(200, { success: true, marketing }));
  contactRequest.mockResolvedValueOnce(response(200, contactForm));
  await openSignup();
  acceptPolicies();
  fireEvent.click(screen.getByRole('checkbox', { name: contactForm.labels.email }));
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByRole('status')).toHaveTextContent(message);
  expect(await screen.findByRole('button', { name: /continue to reactlyve/i })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
  expect(screen.queryByText(/check your inbox/i)).toBeNull();
  expect(screen.getByRole('link', { name: /preference centre/i })).toHaveAttribute(
    'href',
    'https://acceptthis.co.uk/#preferences/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb'
  );
  expect(request).toHaveBeenCalledTimes(2);
  expect(contactRequest).toHaveBeenCalledTimes(1);
});

it.each([
  ['disabled', response(204)],
  ['unsupported', response(404)],
  ['paused', response(409)],
  ['unavailable', response(503)],
  ['invalid', response(200, { ...contactForm, form: 0 })],
  ['for another site', response(200, { ...contactForm, domain: 'example.com' })],
  ['without email options', response(200, { ...contactForm, labels: { sms: 'Text me' } })],
] as const)('keeps signup available when the contact form is %s', async (_, result) => {
  request.mockResolvedValueOnce(response(200, { challenge, policies }));
  contactRequest.mockResolvedValueOnce(result);
  await openSignup();
  expect(contactRequest).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole('checkbox')).toHaveLength(2);
  acceptPolicies();
  expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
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
    expect(contactRequest).not.toHaveBeenCalled();
  }
);

it('clears agreements and contact choices if a policy changes during signup', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, policies: policies.slice(0, 1) }))
    .mockResolvedValueOnce(response(409))
    .mockResolvedValueOnce(response(200, { challenge, policies: [{ kind: 'terms', version: 5 }] }))
    .mockResolvedValueOnce(response(503));
  contactRequest.mockResolvedValue(response(200, contactForm));
  await openSignup();
  const terms = { name: /I agree to the Terms of Use/i };
  const email = { name: contactForm.labels.email };
  fireEvent.click(screen.getByRole('checkbox', terms));
  fireEvent.click(screen.getByRole('checkbox', email));
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reload policies' }));
  expect(await screen.findByRole('checkbox', email)).not.toBeChecked();
  const refreshed = screen.getByRole('checkbox', terms);
  expect(refreshed).not.toBeChecked();
  expect(screen.getByRole('link', { name: /version 5/i })).toBeVisible();
  const submit = screen.getByRole('button', { name: 'Create account' });
  expect(submit).toBeDisabled();
  fireEvent.click(refreshed);
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t confirm');
  expect(JSON.parse(request.mock.calls[3][1].body)).not.toHaveProperty('preferences');
  expect(contactRequest).not.toHaveBeenCalledWith(
    contactEndpoint,
    expect.objectContaining({ method: 'POST' })
  );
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
  contactRequest.mockResolvedValueOnce(response(200, contactForm));
  await openSignup();
  fireEvent.click(screen.getByRole('checkbox', { name: contactForm.labels.email }));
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
  expect(contactRequest).toHaveBeenCalledTimes(1);
});

it('shows a summary after Google and finishes only on Create account, without asking again', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, approved: policies, policies: [] }))
    .mockResolvedValueOnce(response(200, { success: true }));
  contactRequest.mockResolvedValueOnce(response(200, contactForm));
  await openSignup();
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('link', { name: /Terms of Use/i })).toHaveAttribute('href', '/terms?v=4');
  expect(screen.getByRole('link', { name: /Acceptable Use Policy/i })).toHaveAttribute(
    'href',
    '/acceptable-use?v=2'
  );
  expect(screen.queryByRole('checkbox', { name: /I agree/i })).toBeNull();
  expect(screen.getByRole('checkbox', { name: contactForm.labels.email })).not.toBeChecked();
  expect(replace).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/auth/success'));
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({ challenge, agreements: [] });
});

it('asks only for the edition changed during Google sign-in', async () => {
  const current = { kind: 'acceptable', version: 3 };
  request
    .mockResolvedValueOnce(
      response(200, { challenge, approved: [policies[0]], policies: [current] })
    )
    .mockResolvedValueOnce(response(200, { success: true }));
  await openSignup();
  expect(screen.getByRole('link', { name: /version 3/i })).toHaveAttribute(
    'href',
    '/acceptable-use?v=3'
  );
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  const submit = screen.getByRole('button', { name: 'Create account' });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(submit);
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/auth/success'));
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
    challenge,
    agreements: [{ ...current, agreed: true }],
  });
});

it('discards a prepared signup and never sends checked email choices on cancellation', async () => {
  request
    .mockResolvedValueOnce(response(200, { challenge, approved: policies, policies: [] }))
    .mockResolvedValueOnce(response(200));
  contactRequest.mockResolvedValueOnce(response(200, contactForm));
  await openSignup();
  fireEvent.click(screen.getByRole('checkbox', { name: contactForm.labels.email }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel signup' }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
  expect(request).toHaveBeenLastCalledWith(
    '/api/auth/signup',
    expect.objectContaining({
      method: 'DELETE',
      body: JSON.stringify({ challenge }),
    })
  );
});
