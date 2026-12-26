import { act, render, screen, fireEvent } from '@testing-library/react';
import PasscodeEntry from '../PasscodeEntry';

describe('PasscodeEntry', () => {
  afterEach(() => { jest.useRealTimers(); });

  it('calls onSubmitPasscode and shows error on failure', async () => {
    const submit = jest.fn().mockResolvedValue(false);
    render(<PasscodeEntry onSubmitPasscode={submit} />);

    const input = screen.getByLabelText(/passcode/i);
    fireEvent.change(input, { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: /submit/i }));

    expect(submit).toHaveBeenCalledWith('1234');
    expect(await screen.findByText(/incorrect passcode/i)).toBeInTheDocument();
  });

  it('waits for the server cooldown and allows a new attempt without a reload', async () => {
    jest.useFakeTimers();
    const submit = jest.fn().mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 429, data: { retryAfterSeconds: 2 } },
    }).mockResolvedValueOnce(true);
    render(<PasscodeEntry onSubmitPasscode={submit} />);

    const input = screen.getByLabelText(/passcode/i);
    const button = screen.getByRole('button', { name: /submit/i });
    fireEvent.change(input, { target: { value: '1111' } });
    await act(async () => { fireEvent.click(button); });

    expect(screen.getByRole('alert')).toHaveTextContent(/too many attempts/i);
    expect(input).toBeDisabled();
    expect(input).toHaveValue('');
    expect(button).toHaveTextContent('Try again in 2 seconds');
    expect(button).toBeDisabled();
    act(() => { jest.advanceTimersByTime(1000); });
    expect(button).toHaveTextContent('Try again in 1 second');
    act(() => { jest.advanceTimersByTime(1000); });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(input).toBeEnabled();
    expect(submit).toHaveBeenCalledTimes(1);
    fireEvent.change(input, { target: { value: '2222' } });
    await act(async () => { fireEvent.click(button); });
    expect(submit).toHaveBeenLastCalledWith('2222');
  });
});
