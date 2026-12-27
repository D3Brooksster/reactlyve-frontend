import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
