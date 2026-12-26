import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LockKeyhole, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { classNames } from '../../utils/classNames';
import { useRetryAfter } from '../../hooks/useRetryAfter';
import Button from '../common/Button';
import Input from '../common/Input';

interface PasscodeEntryProps {
  onSubmitPasscode: (passcode: string) => Promise<boolean>;
  className?: string;
}

const PasscodeEntry = ({ onSubmitPasscode, className }: PasscodeEntryProps) => {
  const [passcode, setPasscode] = useState('');
  const { retryLabel, handleRateLimit } = useRetryAfter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const disabled = isSubmitting || !!retryLabel;
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!disabled) inputRef.current?.focus();
  }, [disabled]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (disabled || !passcode.trim()) return;

    setIsSubmitting(true);
    setError('');
    try {
      if (await onSubmitPasscode(passcode)) return;
      setPasscode('');
      setError('Incorrect passcode. Please try again.');
    } catch (error) {
      if (handleRateLimit(error)) {
        setPasscode('');
        setVisible(false);
      } else {
        setError('We couldn’t check your passcode. Check your connection and try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className={classNames('card mx-auto w-full max-w-md sm:p-8', className)}>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300">
          <LockKeyhole aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
          Protected message
        </h1>
        <p className="mt-2 text-neutral-600 dark:text-neutral-300">
          Enter the passcode the sender shared with you.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div aria-live="polite">
          <Input
            label="Passcode"
            ref={inputRef}
            type={visible ? 'text' : 'password'}
            value={passcode}
            onChange={event => {
              setPasscode(event.target.value);
              setError('');
            }}
            error={retryLabel ? 'Too many attempts. Please wait before trying again.' : error}
            placeholder="Enter passcode"
            disabled={disabled}
            maxLength={20}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            rightIcon={
              <button
                type="button"
                aria-label={visible ? 'Hide characters' : 'Show characters'}
                onClick={() => setVisible(!visible)}
                className="-mr-2 grid size-10 place-items-center rounded-lg text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-700"
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            }
          />
        </div>
        <Button
          type="submit"
          isLoading={isSubmitting}
          disabled={!passcode.trim() || disabled}
          rightIcon={<ArrowRight size={18} />}
          fullWidth
        >
          {retryLabel || (isSubmitting ? 'Verifying…' : 'Submit passcode')}
        </Button>
      </form>
    </section>
  );
};

export default PasscodeEntry;
