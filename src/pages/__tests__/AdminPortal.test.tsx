import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ModalProps } from '../../components/common/Modal';
import type { EmailAccount, EmailReport, EmailSearchResult } from '../../types/emailReport';
import { adminApi } from '../../services/api';
import AdminPortal from '../AdminPortal';

const mockRefreshProfile = jest.fn();
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' }, refreshProfile: mockRefreshProfile }),
}));
jest.mock('../../services/api', () => ({
  adminApi: {
    getUsers: jest.fn(),
    getUserDetails: jest.fn(),
    updateUserPlan: jest.fn(),
    updateUserRole: jest.fn(),
    updateUserLimits: jest.fn(),
    getModerationSummary: jest.fn(),
    getEmailReport: jest.fn(),
    searchEmailAccounts: jest.fn(),
  },
}));
jest.mock('react-hot-toast', () => ({ success: jest.fn(), error: jest.fn() }));
jest.mock(
  '../../layouts/DashboardLayout',
  () =>
    function TestLayout({ children }: { children: ReactNode }) {
      return <div>{children}</div>;
    }
);
jest.mock(
  '../../components/common/Modal',
  () =>
    function TestDialog({ children, footer, isOpen }: ModalProps) {
      return isOpen ? (
        <div role="dialog">
          {children}
          {footer}
        </div>
      ) : null;
    }
);

const user = {
  id: 'u1',
  name: 'Sample Sender',
  email: 'example@example.org',
  role: 'guest',
  planId: 'free',
  specialOccasionCredits: 0,
};

const emailReport: EmailReport = {
  asOf: '2027-01-01T12:00:00Z',
  enabled: true,
  remindersEnabled: true,
  testOnly: false,
  form: 3,
  privacy: 4,
  total: 14,
  alerts: 2,
  statuses: { on: 7, pending: 3, off: 3, blocked: 1, unknown: 0 },
  limited: false,
  unsubscribes: { marketing: 4, alerts: 3, total: 5 },
  deliveries: [
    { kind: 'next_surprise', sent: 9, delivered: 5, failed: 1, rejected: 2, uncertain: 1 },
    { kind: 'reaction_ready', sent: 7, delivered: 6, failed: 1, rejected: 0, uncertain: 0 },
    { kind: 'getting_started', sent: 0, delivered: 0, failed: 0, rejected: 0, uncertain: 0 },
  ],
  provider: {
    sender: 'sender@example.org',
    asOf: '2027-01-01T11:59:00Z',
    current: { total: 11, unsubscribedViaEmail: 6, hardBounce: 4, complaint: 1, other: 0 },
    recent: { total: 3, unsubscribedViaEmail: 2, hardBounce: 1, complaint: 0, other: 0 },
    undated: 1,
  },
};

const account: EmailAccount = {
  id: user.id,
  name: user.name,
  email: user.email,
  status: 'on',
  consent: 'verified',
  grantedAt: 1798766440000,
  alertSince: '2027-01-01T01:00:00Z',
  invitation: 'dismissed',
  decidedAt: '2027-01-01T00:01:00Z',
  restriction: null,
  stoppedAt: null,
  sent: 9,
  failures: 3,
};

describe('Email communications', () => {
  const overview = adminApi.getEmailReport as jest.Mock;
  const search = adminApi.searchEmailAccounts as jest.Mock;
  const matches: EmailSearchResult = {
    accounts: [account], total: 1, page: 1, pageSize: 10, limited: false,
  };
  const button = (name: string) => screen.getByRole('button', { name });
  const field = () => screen.getByRole('searchbox', { name: 'Find an email account' });
  const filter = () => screen.getByRole('combobox', { name: 'Filter email accounts' });
  const tile = (label: string) => screen.getByText(label).nextElementSibling;

  beforeEach(() => {
    overview.mockReset().mockResolvedValue({ data: emailReport });
    search.mockReset().mockResolvedValue({ data: matches });
    (adminApi.getUsers as jest.Mock).mockResolvedValue({ data: [user] });
    (adminApi.getModerationSummary as jest.Mock).mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/admin');
  });

  async function openEmail() {
    window.history.replaceState(null, '', '/admin#email-communications');
    await act(async () => {
      render(<AdminPortal />);
    });
    expect(screen.getByRole('heading', { name: 'Email communications', level: 1 })).toBeVisible();
  }

  async function click(name: string) {
    await act(async () => {
      fireEvent.click(button(name));
    });
  }

  function openDetails(label: string) {
    const summary = screen.getByText(label).closest('summary')!;
    const details = summary.closest('details')!;
    expect(details).not.toHaveAttribute('open');
    fireEvent.click(summary);
    expect(details).toHaveAttribute('open');
    return within(details);
  }

  function expectNoIdentity() {
    expect(document.body).not.toHaveTextContent(user.name);
    expect(document.body).not.toHaveTextContent(user.email);
  }

  it('loads only aggregate data and sums all three categories without counting uncertain sends as failures', async () => {
    await openEmail();
    expect(overview).toHaveBeenCalledTimes(1);
    expect(adminApi.getUsers).not.toHaveBeenCalled();
    expect(adminApi.getModerationSummary).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
    expectNoIdentity();
    expect(screen.getByText('Sending enabled')).toBeVisible();
    expect(tile('Reminders on')).toHaveTextContent('7 of 14');
    expect(screen.getByText('2 reaction alerts on')).toBeVisible();
    expect(tile('Emails sent')).toHaveTextContent(/^16$/);
    expect(screen.getByText('11 delivered')).toBeVisible();
    expect(tile('Delivery issues')).toHaveTextContent(/^4$/);
    expect(screen.getByText('2 failed · 2 rejected')).toBeVisible();
    expect(tile('Unsubscribes')).toHaveTextContent(/^5$/);
    expect(screen.queryByRole('button', { name: 'Show unknown accounts' })).toBeNull();
    expect(screen.queryByText('No matching accounts.')).toBeNull();
    const table = within(screen.getByRole('table', { name: 'Email activity' }));
    const cells = (name: RegExp) =>
      within(table.getByRole('row', { name })).getAllByRole('cell').map(cell => cell.textContent);
    expect(cells(/Next surprise/)).toEqual(['9', '5', '1', '2']);
    expect(cells(/First surprise/)).toEqual(['0', '0', '0', '0']);
    expect(cells(/Reaction ready/)).toEqual(['7', '6', '1', '0']);
    expect(screen.getByText(/unknown outcome/)).toBeVisible();
  });

  it('separates current Brevo blocks from overlapping 30-day unsubscribe events', async () => {
    await openEmail();
    expect(screen.getByText('11 blocked')).toBeVisible();
    const sender = openDetails('Sender & consent');
    expect(sender.getByText(/sender@example\.org/)).toBeVisible();
    expect(sender.getByText('Unsubscribed').nextElementSibling).toHaveTextContent(/^6$/);
    expect(sender.getByText('Hard bounces').nextElementSibling).toHaveTextContent(/^4$/);
    expect(sender.getByText('Complaints').nextElementSibling).toHaveTextContent(/^1$/);
    expect(sender.getByText(/4 marketing stops and 3 alert turn-offs/)).toHaveTextContent(/overlaps/);
    expect(tile('Unsubscribes')).toHaveTextContent(/^5$/);
    expect(sender.getByText(/AcceptThis form v3.*Privacy v4/)).toBeVisible();
    expect(search).not.toHaveBeenCalled();
    expectNoIdentity();
  });

  it('keeps unavailable data and unknown consent distinct from a measured zero', async () => {
    overview.mockResolvedValueOnce({
      data: {
        ...emailReport,
        statuses: { on: 0, pending: 0, off: 0, blocked: 1, unknown: 13 },
        deliveries: emailReport.deliveries.slice(1),
        provider: null,
        limited: true,
      },
    });
    search.mockResolvedValueOnce({
      data: {
        ...matches,
        accounts: [{ ...account, status: 'unknown', consent: 'unknown', grantedAt: null }],
      },
    });
    await openEmail();
    expect(tile('Reminders on')).toHaveTextContent('Unavailable of 14');
    expect(tile('Emails sent')).toHaveTextContent('Unavailable');
    expect(screen.getByText(/Some delivery figures are unavailable/)).toBeVisible();
    expect(button('Show unknown accounts')).toHaveTextContent('13');
    expect(button('Show off accounts')).toHaveTextContent('0');
    expect(screen.getByText(/Consent checks paused/)).toBeVisible();
    expect(openDetails('Sender & consent').getByText(/Brevo blocklist unavailable/)).toBeVisible();
    await click('Show unknown accounts');
    expect(search).toHaveBeenCalledWith(
      { query: '', status: 'unknown', page: 1 }, expect.any(AbortSignal)
    );
    const details = openDetails(user.name);
    expect(details.getByText('Reminder consent').nextElementSibling).toHaveTextContent('Unknown');
    expect(details.queryByText('No current consent')).toBeNull();
    await click('Refresh');
    expect(overview).toHaveBeenCalledTimes(2);
    expect(search).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Consent checks paused/)).toBeNull();
    expectNoIdentity();
  });

  it('submits a trimmed query with Enter, shows separate consent, alerts and invitation details, and clears', async () => {
    const keyboard = userEvent.setup({ delay: null });
    await openEmail();
    const input = field();
    expect(input).toHaveAttribute('placeholder', 'Name or email');
    expect(button('Search')).toBeDisabled();
    input.focus();
    fireEvent.change(input, { target: { value: '  example@example.org  ' } });
    expect(search).not.toHaveBeenCalled();
    expectNoIdentity();
    await keyboard.keyboard('{Enter}');
    expect(search).toHaveBeenCalledWith(
      { query: user.email, status: 'all', page: 1 }, expect.any(AbortSignal)
    );
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#email-communications');
    expect(screen.getByText(user.email)).toBeVisible();
    const details = openDetails(user.name);
    expect(details.getByText('Reminder consent').nextElementSibling).toHaveTextContent('Verified');
    expect(details.getByText('Reaction alerts').nextElementSibling).toHaveTextContent('On');
    expect(details.getByText('Invitation').nextElementSibling).toHaveTextContent('Dismissed');
    expect(details.getByText('3 failed or rejected')).toBeVisible();
    await click('Clear');
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    expect(filter()).toHaveValue('all');
    expect(search).toHaveBeenCalledTimes(1);
    expectNoIdentity();
  });

  it('keeps status chips and filters in sync, including keyboard selection and empty results', async () => {
    const keyboard = userEvent.setup({ delay: null });
    search.mockResolvedValueOnce({
      data: {
        ...matches,
        accounts: [{
          ...account, status: 'blocked', consent: 'none', grantedAt: null, restriction: 'marketing',
        }],
      },
    }).mockResolvedValueOnce({ data: { ...matches, total: 0, accounts: [] } });
    await openEmail();
    const blocked = button('Show blocked accounts');
    blocked.focus();
    await keyboard.keyboard('{Enter}');
    expect(blocked).toHaveAttribute('aria-pressed', 'true');
    expect(filter()).toHaveValue('blocked');
    const details = openDetails(user.name);
    expect(details.getByText('No current consent')).toBeVisible();
    expect(details.getByText('Marketing stopped')).toBeVisible();
    await act(async () => {
      fireEvent.change(filter(), { target: { value: 'pending' } });
    });
    expect(search).toHaveBeenLastCalledWith(
      { query: '', status: 'pending', page: 1 }, expect.any(AbortSignal)
    );
    expect(button('Show pending accounts')).toHaveAttribute('aria-pressed', 'true');
    expect(blocked).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('No matching accounts.')).toBeVisible();
    expectNoIdentity();
    await click('Show pending accounts');
    expect(filter()).toHaveValue('all');
    expect(search).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('No matching accounts.')).toBeNull();
  });

  it('paginates on the server with the active query and status, replacing the previous page', async () => {
    const page = { ...matches, total: 2, pageSize: 1 };
    const other = { ...account, id: 'u2', name: 'Other Sender', email: 'other@example.org' };
    search.mockResolvedValueOnce({ data: page })
      .mockResolvedValueOnce({ data: { ...page, page: 2, accounts: [other] } })
      .mockResolvedValueOnce({ data: page });
    await openEmail();
    fireEvent.change(field(), { target: { value: 'Sender' } });
    await click('Show on accounts');
    expect(button('Previous')).toBeDisabled();
    await click('Next');
    expect(search).toHaveBeenLastCalledWith(
      { query: 'Sender', status: 'on', page: 2 }, expect.any(AbortSignal)
    );
    expect(screen.getByText(/Page 2 of 2/)).toHaveFocus();
    expect(button('Next')).toBeDisabled();
    expect(screen.getByText(other.name)).toBeVisible();
    expectNoIdentity();
    await click('Previous');
    expect(search).toHaveBeenLastCalledWith(
      { query: 'Sender', status: 'on', page: 1 }, expect.any(AbortSignal)
    );
    expect(screen.queryByText(other.email)).toBeNull();
    expect(screen.getByText(user.email)).toBeVisible();
  });

  it('retries a failed lookup and discards late results after Clear', async () => {
    let finish!: () => void;
    search.mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(
      new Promise(resolve => {
        finish = () => resolve({ data: matches });
      })
    );
    await openEmail();
    fireEvent.change(field(), { target: { value: 'Sample' } });
    await click('Search');
    expect(screen.getByRole('alert')).toHaveTextContent(/Accounts couldn’t be loaded/);
    await click('Search');
    expect(button('Search')).toBeDisabled();
    await click('Clear');
    expect(search.mock.calls[1][1].aborted).toBe(true);
    await act(async () => finish());
    expect(screen.queryByRole('alert')).toBeNull();
    expectNoIdentity();
  });

  it('retries an overview outage and keeps user data out of the email view after switching tabs', async () => {
    overview.mockRejectedValueOnce(new Error('offline'));
    await openEmail();
    expect(screen.getByRole('alert')).toHaveTextContent('Email activity couldn’t be loaded');
    await click('Refresh');
    expect(overview).toHaveBeenCalledTimes(2);
    expect(field()).toBeVisible();
    expect(adminApi.getUsers).not.toHaveBeenCalled();
    expect(adminApi.getModerationSummary).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Users' }));
    expect(await screen.findByText(user.name, {}, { timeout: 10000 })).toBeVisible();
    expect(adminApi.getUsers).toHaveBeenCalledTimes(1);
    expect(adminApi.getModerationSummary).toHaveBeenCalledTimes(1);
    expect(overview).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('link', { name: 'Email communications' }));
    await screen.findByRole('searchbox', { name: 'Find an email account' }, { timeout: 10000 });
    expect(overview).toHaveBeenCalledTimes(3);
    expect(search).not.toHaveBeenCalled();
    expectNoIdentity();
  });
});

async function openAccount() {
  (adminApi.getUsers as jest.Mock).mockResolvedValue({ data: [user] });
  (adminApi.getModerationSummary as jest.Mock).mockResolvedValue({ data: { u1: 2 } });
  render(<AdminPortal />);
  fireEvent.click(await screen.findByText('Sample Sender'));
}

it('assigns a named plan only on confirmation and retains role and pending reviews', async () => {
  await openAccount();
  (adminApi.updateUserPlan as jest.Mock).mockResolvedValueOnce({
    data: { user: { ...user, planId: 'creator' } },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Manage plan' }));
  expect(screen.getByRole('radio', { name: /^Free/ })).toBeDisabled();
  fireEvent.click(screen.getByRole('radio', { name: /^Creator/ }));
  expect(adminApi.updateUserPlan).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Assign Creator' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(adminApi.updateUserPlan).toHaveBeenCalledWith('u1', { plan: 'creator' });
  expect(screen.getByText('Creator')).toBeInTheDocument();
  expect(screen.getByText('2 pending reviews')).toBeInTheDocument();
  expect(screen.getByRole('combobox')).toHaveValue('guest');
  expect(adminApi.updateUserRole).not.toHaveBeenCalled();
});

it.each([
  [409, 'SUBSCRIPTION_AGREEMENT_REQUIRED', 'https://reactlyve.com/pricing/request/special-occasion'],
  [503, 'SUBSCRIPTION_AGREEMENT_UNAVAILABLE', 'couldn’t verify the Subscription Terms'],
] as const)('distinguishes %s subscription errors from credit conflicts', async (status, code, message) => {
  await openAccount();
  (adminApi.updateUserPlan as jest.Mock).mockRejectedValueOnce({
    isAxiosError: true,
    response: { status, data: { code } },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Manage plan' }));
  fireEvent.click(screen.getByRole('radio', { name: /^Special Occasion/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Add 1 credit' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(adminApi.getUserDetails).not.toHaveBeenCalled();
});

it('requires fresh confirmation if the one-off credit balance changed', async () => {
  await openAccount();
  (adminApi.updateUserPlan as jest.Mock)
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 409 } })
    .mockResolvedValueOnce({ data: { user: { ...user, specialOccasionCredits: 2 } } });
  (adminApi.getUserDetails as jest.Mock).mockResolvedValueOnce({
    data: { ...user, specialOccasionCredits: 1 },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Manage plan' }));
  const selectCredit = () =>
    fireEvent.click(screen.getByRole('radio', { name: /^Special Occasion/ }));
  const confirmGrant = () => fireEvent.click(screen.getByRole('button', { name: 'Add 1 credit' }));
  selectCredit();
  confirmGrant();
  expect(await screen.findByRole('alert')).toHaveTextContent(/balance changed/);
  expect(adminApi.updateUserPlan).toHaveBeenCalledTimes(1);
  expect(adminApi.updateUserPlan).toHaveBeenCalledWith('u1', {
    plan: 'special-occasion',
    expectedCredits: 0,
  });
  expect(screen.getByRole('button', { name: 'Assign plan' })).toBeDisabled();
  selectCredit();
  confirmGrant();
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(adminApi.updateUserPlan).toHaveBeenLastCalledWith('u1', {
    plan: 'special-occasion',
    expectedCredits: 1,
  });
  expect(screen.getByText(/2 Special Occasion credits/)).toBeInTheDocument();
  expect(mockRefreshProfile).toHaveBeenCalled();
  expect(screen.getByText('Free')).toBeInTheDocument();
});

it('keeps quotas and credits separate from role changes', async () => {
  await openAccount();
  (adminApi.updateUserRole as jest.Mock).mockResolvedValueOnce({ data: { role: 'user' } });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'user' } });
  await waitFor(() => expect(screen.getByRole('combobox')).toHaveValue('user'));
  expect(adminApi.updateUserLimits).not.toHaveBeenCalled();
  expect(adminApi.updateUserPlan).not.toHaveBeenCalled();
  expect(screen.getByText('Free')).toBeInTheDocument();
});

it('shows Custom after editing manual limits, including snake_case updates', async () => {
  await openAccount();
  (adminApi.getUserDetails as jest.Mock).mockResolvedValueOnce({ data: user });
  (adminApi.updateUserLimits as jest.Mock).mockResolvedValueOnce({
    data: {
      user: { id: user.id, role: user.role, plan_id: 'custom', special_occasion_credits: 1 },
    },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Usage limits' }));
  fireEvent.change(await screen.findByLabelText(/Max Messages/), { target: { value: '12' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Limits' }));
  expect(await screen.findByText('Custom')).toBeInTheDocument();
  expect(screen.getByText(/1 Special Occasion credit/)).toBeInTheDocument();
});
