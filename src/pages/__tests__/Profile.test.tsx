import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { profileApi } from '../../services/api';
import Profile from '../Profile';

jest.mock(
  '../../layouts/DashboardLayout',
  () =>
    function TestLayout({ children }: { children: ReactNode }) {
      return <main>{children}</main>;
    }
);
jest.mock('../../services/api', () => ({
  profileApi: {
    getEmailPreferences: jest.fn(),
    setReactionEmail: jest.fn(),
    stopMarketingEmails: jest.fn(),
  },
}));
const mockRefresh = jest.fn().mockResolvedValue(true);
const mockUser = {
  id: 'example',
  googleId: null as string | null,
  name: 'Example',
  email: 'member@example.com',
  role: 'user',
  planId: 'free',
  policyReview: 'required',
};
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, refreshProfile: mockRefresh }),
}));

const emailSettings = { available: true, reactionReady: false, marketingSuppressed: false };
const reactionLabel = { name: /email me when a reaction is ready/i };
beforeEach(() => {
  mockUser.role = 'user';
  mockUser.googleId = null;
  (profileApi.setReactionEmail as jest.Mock).mockReset();
  (profileApi.stopMarketingEmails as jest.Mock).mockReset();
  (profileApi.getEmailPreferences as jest.Mock).mockResolvedValue({
    data: { ...emailSettings, available: false },
  });
});

async function openProfile() {
  // Resolve the profile and preferences before querying the notification controls.
  await act(async () => {
    render(
      <MemoryRouter>
        <Profile />
      </MemoryRouter>
    );
  });
}

async function toggleSetting(control: HTMLElement) {
  await act(async () => {
    fireEvent.click(control);
  });
}

it('allows a recent profile on mount but forces a new read on retry', async () => {
  mockRefresh.mockResolvedValueOnce(false);
  render(<MemoryRouter><Profile /></MemoryRouter>);
  fireEvent.click(await screen.findByText('Try again'));
  expect(await screen.findByText('Account policies')).toBeVisible();
  expect(mockRefresh).toHaveBeenNthCalledWith(1, { ifStale: true });
  expect(mockRefresh).toHaveBeenNthCalledWith(2, { ifStale: false });
});

it.each(['user', 'guest'])('shows the hosted contact centre only for members (%s)', async role => {
  mockUser.role = role;
  render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>
  );
  expect(await screen.findByText('Account policies')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute('href', '/terms');
  expect(screen.getByRole('link', { name: 'Privacy Notice' })).toHaveAttribute('target', '_blank');
  expect(screen.getByRole('link', { name: 'Privacy requests' })).toHaveAttribute(
    'href',
    '/privacy#privacy-requests'
  );
  expect(screen.getByRole('button', { name: 'Cookie choices' })).toBeVisible();
  const link = screen.queryByRole('link', { name: /manage contact preferences/i });
  if (role === 'guest') {
    expect(link).toBeNull();
    expect(screen.queryByRole('button', { name: /stop all marketing emails/i })).toBeNull();
    expect(profileApi.getEmailPreferences).not.toHaveBeenCalled();
    return;
  }
  // A pending terms review must not block withdrawal or prefill the visitor’s identity.
  expect(screen.getByText(/earlier permissions pause until you choose again/i)).toBeVisible();
  expect(link).toHaveAttribute(
    'href',
    'https://acceptthis.co.uk/#preferences/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb'
  );
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});

it('stops marketing for a signed-in free member independently of reaction alerts', async () => {
  mockUser.role = 'guest';
  mockUser.googleId = 'free-google-member';
  const settings = { ...emailSettings, reactionReady: true };
  (profileApi.getEmailPreferences as jest.Mock).mockResolvedValue({ data: settings });
  (profileApi.stopMarketingEmails as jest.Mock).mockResolvedValue({
    data: { ...settings, marketingSuppressed: true },
  });
  await openProfile();
  const stop = screen.getByRole('button', { name: 'Stop all marketing emails' });
  expect(stop).toHaveAccessibleDescription(/stays in effect even if you change/i);
  expect(profileApi.stopMarketingEmails).not.toHaveBeenCalled();
  await toggleSetting(stop);
  expect(profileApi.stopMarketingEmails).toHaveBeenCalledTimes(1);
  expect(profileApi.setReactionEmail).not.toHaveBeenCalled();
  expect(screen.getByRole('checkbox', reactionLabel)).toBeChecked();
  expect(screen.getByText(/marketing emails are blocked/i)).toBeVisible();
  expect(screen.queryByRole('button', { name: /marketing emails/i })).toBeNull();
  expect(screen.getByRole('link', { name: /manage contact preferences/i })).toBeVisible();
});

it('offers a retry when a marketing stop cannot be confirmed, even while alerts are paused', async () => {
  const paused = { ...emailSettings, available: false };
  (profileApi.stopMarketingEmails as jest.Mock)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: paused })
    .mockResolvedValueOnce({ data: { ...paused, marketingSuppressed: true } });
  await openProfile();
  const stop = screen.getByRole('button', { name: 'Stop all marketing emails' });
  await toggleSetting(stop);
  expect(screen.getByRole('alert')).toHaveTextContent(/withdraw your choices in AcceptThis/i);
  expect(stop).toBeEnabled();
  await toggleSetting(stop);
  expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t confirm/i);
  expect(screen.queryByText(/marketing emails are blocked/i)).toBeNull();
  await toggleSetting(stop);
  expect(screen.getByText(/marketing emails are blocked/i)).toBeVisible();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('saves and withdraws account-wide notification requests independently of marketing', async () => {
  mockUser.role = 'guest';
  mockUser.googleId = 'free-google-member';
  const settings = { ...emailSettings, marketingSuppressed: true };
  (profileApi.getEmailPreferences as jest.Mock).mockResolvedValue({ data: settings });
  let confirmSave!: () => void;
  (profileApi.setReactionEmail as jest.Mock)
    .mockReturnValueOnce(new Promise(resolve => {
      confirmSave = () => resolve({ data: { ...settings, reactionReady: true } });
    }))
    .mockResolvedValueOnce({ data: settings });
  await openProfile();
  const checkbox = screen.getByRole('checkbox', reactionLabel);
  expect(screen.getByRole('link', { name: /manage contact preferences/i })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
  expect(checkbox).not.toBeChecked();
  expect(checkbox).toHaveAccessibleDescription(/all your messages/i);
  expect(screen.getByText(/marketing emails are blocked/i)).toBeVisible();
  expect(screen.queryByRole('button', { name: /marketing emails/i })).toBeNull();
  expect(profileApi.setReactionEmail).not.toHaveBeenCalled();
  fireEvent.click(checkbox);
  expect(checkbox).toBeDisabled();
  await act(async () => confirmSave());
  expect(screen.getByText('Reaction emails are on.')).toBeVisible();
  expect(checkbox).toBeChecked();
  expect(profileApi.setReactionEmail).toHaveBeenNthCalledWith(1, true);
  await toggleSetting(checkbox);
  expect(screen.getByText('Reaction emails are off.')).toBeVisible();
  expect(checkbox).not.toBeChecked();
  expect(profileApi.setReactionEmail).toHaveBeenNthCalledWith(2, false);
  expect(screen.getByText(/marketing emails are blocked/i)).toBeVisible();
});

it('keeps the last confirmed setting on a failed save and allows retry', async () => {
  (profileApi.getEmailPreferences as jest.Mock).mockResolvedValue({
    data: { ...emailSettings, reactionReady: true },
  });
  (profileApi.setReactionEmail as jest.Mock)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: emailSettings });
  await openProfile();
  const checkbox = screen.getByRole('checkbox', reactionLabel);
  await toggleSetting(checkbox);
  expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t confirm your change/i);
  expect(checkbox).toBeChecked();
  expect(checkbox).toBeEnabled();
  await toggleSetting(checkbox);
  expect(screen.getByText('Reaction emails are off.')).toBeVisible();
  expect(checkbox).not.toBeChecked();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('allows withdrawal but never a new subscription while notifications are paused', async () => {
  const paused = { ...emailSettings, available: false };
  (profileApi.getEmailPreferences as jest.Mock).mockResolvedValue({
    data: { ...paused, reactionReady: true },
  });
  (profileApi.setReactionEmail as jest.Mock).mockResolvedValueOnce({ data: paused });
  await openProfile();
  expect(screen.queryByRole('alert')).toBeNull();
  const withdraw = screen.getByRole('button', { name: 'Turn off reaction emails' });
  expect(screen.queryByRole('checkbox', reactionLabel)).toBeNull();
  await toggleSetting(withdraw);
  expect(screen.getByText('Reaction emails are off.')).toBeVisible();
  expect(profileApi.setReactionEmail).toHaveBeenCalledWith(false);
  expect(withdraw).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox', reactionLabel)).toBeNull();
});

it.each(['offline', 'malformed', 'missing'])(
  'keeps the contact centre available and restores withdrawal controls on retry (%s)',
  async failure => {
    const load = profileApi.getEmailPreferences as jest.Mock;
    if (failure === 'offline') load.mockRejectedValueOnce(new Error('offline'));
    else {
      const data = failure === 'missing' ? null : { ...emailSettings, reactionReady: 'false' };
      load.mockResolvedValueOnce({ data });
    }
    load.mockResolvedValueOnce({ data: { ...emailSettings, reactionReady: true } });
    await openProfile();
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t load.*email settings/i);
    expect(screen.getByRole('link', { name: /manage contact preferences/i })).toBeVisible();
    expect(screen.queryByRole('checkbox', reactionLabel)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Stop all marketing emails' })).toBeNull();

    await toggleSetting(screen.getByRole('button', { name: 'Retry loading email settings' }));
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('checkbox', reactionLabel)).toBeChecked();
    expect(screen.getByRole('button', { name: 'Stop all marketing emails' })).toBeEnabled();
    expect(profileApi.setReactionEmail).not.toHaveBeenCalled();
    expect(profileApi.stopMarketingEmails).not.toHaveBeenCalled();
  }
);
