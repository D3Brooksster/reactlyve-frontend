import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LockKeyhole, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { classNames } from '../../utils/classNames';
import Button from '../common/Button';
import Input from '../common/Input';

interface PasscodeEntryProps {
  onSubmitPasscode: (passcode: string) => Promise<boolean>;
  maxAttempts?: number;
  className?: string;
}

const PasscodeEntry = ({ onSubmitPasscode, maxAttempts = 5, className }: PasscodeEntryProps) => {
  const [passcode, setPasscode] = useState('');
  const [attemptsLeft, setAttemptsLeft] = useState(maxAttempts);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isSubmitting && attemptsLeft > 0) inputRef.current?.focus();
  }, [isSubmitting, attemptsLeft]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting || attemptsLeft <= 0 || !passcode.trim()) return;

    setIsSubmitting(true);
    setError('');
    try {
      if (await onSubmitPasscode(passcode)) return;
      const remaining = attemptsLeft - 1;
      setAttemptsLeft(remaining);
      setPasscode('');
      setError(
        remaining > 0
          ? `Incorrect passcode. You have ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} left.`
          : 'Too many failed attempts. Please try again later.'
      );
    } catch {
      setError('We couldn’t check your passcode. Check your connection and try again.');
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
            error={error}
            placeholder="Enter passcode"
            disabled={isSubmitting || attemptsLeft <= 0}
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
          disabled={!passcode.trim() || attemptsLeft <= 0}
          rightIcon={<ArrowRight size={18} />}
          fullWidth
        >
          {isSubmitting ? 'Verifying…' : 'Submit passcode'}
        </Button>
      </form>
    </section>
  );
};

export default PasscodeEntry;
