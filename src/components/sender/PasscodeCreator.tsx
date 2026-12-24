import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { getPasswordStrength } from '../../utils/validators';
import { classNames } from '../../utils/classNames';
import Input from '../common/Input';

interface PasscodeCreatorProps {
  onPasscodeChange: (passcode: string) => void;
  onTogglePasscode: (enabled: boolean) => void;
  enabled?: boolean;
  minLength?: number;
  className?: string;
  disabled?: boolean;
}

const PasscodeCreator = ({
  onPasscodeChange,
  onTogglePasscode,
  enabled = false,
  minLength = 4,
  className,
  disabled = false,
}: PasscodeCreatorProps) => {
  const [passcode, setPasscode] = useState('');
  const strength = getPasswordStrength(passcode);
  const tooShort = passcode.length > 0 && passcode.trim().length < minLength;

  const changePasscode = (value: string) => {
    setPasscode(value);
    onPasscodeChange(value);
  };

  const generatePasscode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*';
    const bytes = crypto.getRandomValues(new Uint8Array(Math.max(minLength, 8)));
    changePasscode(Array.from(bytes, byte => chars[byte % chars.length]).join(''));
  };

  return (
    <div className={classNames('space-y-3', className)}>
      <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-semibold">
        <input
          type="checkbox"
          checked={enabled}
          onChange={event => {
            onTogglePasscode(event.target.checked);
            if (!event.target.checked) setPasscode('');
          }}
          disabled={disabled}
          className="size-5 shrink-0 rounded-md border-neutral-300 text-primary-600 focus:ring-primary-500 dark:border-neutral-600 dark:bg-neutral-900 dark:checked:bg-primary-600"
        />
        Protect this message with a passcode
      </label>
      {enabled && (
        <div>
          <Input
            label="Passcode"
            type="text"
            value={passcode}
            onChange={event => changePasscode(event.target.value)}
            placeholder={`At least ${minLength} characters`}
            disabled={disabled}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            minLength={minLength}
            error={tooShort ? `Enter at least ${minLength} characters.` : undefined}
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
            {passcode && !tooShort && (
              <span className="text-xs text-neutral-600 dark:text-neutral-300">
                {['Weak', 'Weak', 'Fair', 'Good', 'Strong'][strength]} passcode
              </span>
            )}
            <button
              type="button"
              onClick={generatePasscode}
              disabled={disabled}
              className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-lg text-sm font-semibold text-primary-700 hover:underline dark:text-primary-300"
            >
              <RefreshCw size={14} aria-hidden="true" /> Generate
            </button>
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            Send the passcode separately. Anyone opening the link will need it.
          </p>
        </div>
      )}
    </div>
  );
};

export default PasscodeCreator;
