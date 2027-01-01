import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ModalProps } from '../../components/common/Modal';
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
    getEmailConsent: jest.fn(),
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

const emailReport = {
  asOf: '2027-01-01T12:00:00Z',
  enabled: true,
  remindersEnabled: true,
  testOnly: false,
  form: 3,
  privacy: 4,
  unsubscribes: { marketing: 2, alerts: 1 },
  deliveries: [
    { kind: 'next_surprise', sent: 9, delivered: 5, failed: 1, rejected: 2, uncertain: 1 },
  ],
  provider: null,
  accounts: [
    { id: 'u1', alertSince: '2027-01-01T01:00:00Z', sent: 9, failures: 3, invitation: 'dismissed' },
  ],
};

async function openEmail() {
  (adminApi.getUsers as jest.Mock).mockResolvedValue({ data: [user] });
  (adminApi.getModerationSummary as jest.Mock).mockResolvedValue({ data: {} });
  window.history.replaceState(null, '', '/admin#email-communications');
  const page = render(<AdminPortal />);
  window.history.replaceState(null, '', '/admin');
  await screen.findByRole('heading', { name: 'Email communications' });
  return page;
}

it('shows live reminder consent, independent alert preferences and 30-day outcomes', async () => {
  (adminApi.getEmailReport as jest.Mock).mockResolvedValue({ data: emailReport });
  (adminApi.getEmailConsent as jest.Mock).mockResolvedValue({
    data: {
      limited: false,
      decisions: { u1: { consent: 'verified', grantedAt: 1798766440000 } },
    },
  });
  await openEmail();
  expect(await screen.findByText('Verified')).toBeInTheDocument();
  expect(screen.getByText('On')).toBeInTheDocument();
  expect(screen.getByText('Dismissed')).toBeInTheDocument();
  expect(screen.getByText(/2 marketing stops and 1 alert/)).toBeInTheDocument();
  expect(screen.getByText(/Brevo blocklist unavailable/)).toBeInTheDocument();
  const delivery = screen.getByRole('row', { name: /Next surprise/ });
  expect(
    within(delivery)
      .getAllByRole('cell')
      .map(c => c.textContent)
  ).toEqual(['9', '5', '1', '2']);
  fireEvent.change(screen.getByLabelText('Find an email account'), {
    target: { value: 'missing' },
  });
  expect(screen.getByText('No matching accounts.')).toBeInTheDocument();
});

it('separates current Brevo blocks from Reactlyve unsubscribe events', async () => {
  (adminApi.getEmailReport as jest.Mock).mockResolvedValue({
    data: {
      ...emailReport,
      accounts: [],
      provider: {
        sender: 'sender@example.org',
        asOf: emailReport.asOf,
        current: { total: 11, unsubscribedViaEmail: 6, hardBounce: 4, complaint: 1, other: 0 },
      },
    },
  });
  await openEmail();
  expect(await screen.findByText(/11 currently blocked/)).toBeInTheDocument();
  expect(screen.getByText('Unsubscribed').nextElementSibling).toHaveTextContent('6');
  expect(screen.getByText('Unsubscribes').nextElementSibling).toHaveTextContent('3');
});

it('keeps unknown consent distinct from missing permission or a local stop and can refresh', async () => {
  (adminApi.getEmailReport as jest.Mock).mockResolvedValue({
    data: {
      ...emailReport,
      accounts: [{ ...emailReport.accounts[0], restriction: 'marketing' }],
    },
  });
  (adminApi.getEmailConsent as jest.Mock)
    .mockResolvedValueOnce({ data: { decisions: {}, limited: true } })
    .mockResolvedValueOnce({ data: { decisions: { u1: { consent: 'none' } }, limited: false } });
  await openEmail();
  expect(await screen.findByText('Unknown')).toBeInTheDocument();
  expect(screen.getByText(/Consent checks paused/)).toBeInTheDocument();
  expect(screen.getByText('Marketing stopped')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(await screen.findByText('No current consent')).toBeInTheDocument();
  expect(screen.queryByText('Verified')).not.toBeInTheDocument();
});

it('only loads communications on the email section and retries report outages', async () => {
  (adminApi.getEmailReport as jest.Mock)
    .mockReset()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: { ...emailReport, accounts: [] } });
  await openAccount();
  expect(adminApi.getEmailReport).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('link', { name: 'Email communications' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t be loaded');
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(await screen.findByText('No matching accounts.')).toBeInTheDocument();
  window.history.replaceState(null, '', '/admin');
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
