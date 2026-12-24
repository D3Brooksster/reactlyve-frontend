import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LinkGenerator from '../LinkGenerator';
import { showToast } from '../../common/ErrorToast';

jest.mock('../../../services/api', () => ({
  messageLinksApi: { list: jest.fn() },
}));

jest.mock('../../common/ErrorToast', () => ({
  showToast: jest.fn(),
}));

describe('LinkGenerator', () => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

  beforeEach(() => {
    jest.useFakeTimers();
    Object.defineProperty(navigator, 'clipboard', {
      writable: true,
      value: { writeText: jest.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('copies link to clipboard and shows toast', async () => {
    render(<LinkGenerator shareableLink="https://example.com" hasPasscode={false} />);

    await user.click(screen.getByRole('button', { name: /copy link/i }));
    await Promise.resolve();

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('https://example.com');
    expect(showToast).toHaveBeenCalledWith({
      message: 'Link copied to clipboard',
      type: 'success',
    });

    act(() => {
      jest.runAllTimers();
    });
  });

  it('shares only the URL and keeps passcode copying separate', async () => {
    const url = 'https://example.com/view/m';
    const passcode = 'SAMPLE987';
    const share = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    try {
      render(<LinkGenerator shareableLink={url} hasPasscode passcode={passcode} />);
      const mail = screen.getByRole('link', { name: 'Email' }).getAttribute('href')!;
      expect(decodeURIComponent(mail)).toContain(url);
      expect(decodeURIComponent(mail)).not.toContain(passcode);
      await user.click(screen.getByRole('button', { name: 'Share' }));
      expect(share).toHaveBeenCalledWith(expect.objectContaining({ url }));
      expect(share.mock.calls[0][0].text).not.toContain(passcode);
      await user.click(screen.getByRole('button', { name: 'Copy passcode' }));
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(passcode);
      act(() => {
        jest.runAllTimers();
      });
    } finally {
      Reflect.deleteProperty(navigator, 'share');
    }
  });
});
