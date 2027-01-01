import { type Dispatch, useEffect, useState } from 'react';
import EmailMeasurement from './EmailMeasurement';
import { policyPath } from '../../utils/policyLinks';
import {
  loadPreferences,
  type PreferenceForm,
  type SignupPreferences,
} from '../../utils/signupPreferences';

interface Props {
  disabled: boolean;
  selection?: SignupPreferences;
  onChange: Dispatch<SignupPreferences | undefined>;
}

export default function SignupEmailChoices({ disabled, selection, onChange }: Props) {
  const [options, setOptions] = useState<PreferenceForm | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    void loadPreferences(controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setOptions(result);
      })
      .catch(() => {
        // An unavailable preference form must never prevent account creation.
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  if (!options) return null;
  const { form, privacy, labels, days } = options;
  const emailKeys = ['email', 'updates', 'reminders'].filter(key => labels[key]);
  if (!emailKeys.length) return null;

  function toggle(key: string, checked: boolean) {
    // AcceptThis needs a boolean for every configured purpose, including those
    // not offered on Reactlyve. Only the displayed email options can be true.
    const choices = Object.fromEntries(
      Object.keys(labels).map(name => [
        name,
        name === key ? checked : selection?.choices[name] === true,
      ])
    );
    onChange(Object.values(choices).some(Boolean) ? { form, privacy, choices } : undefined);
  }

  return (
    <fieldset
      className="mb-6 space-y-3 rounded-xl bg-neutral-50 p-4 dark:bg-neutral-800"
      disabled={disabled}
    >
      <legend className="sr-only">Emails from Reactlyve (optional)</legend>
      <p className="font-semibold" aria-hidden="true">
        Emails from Reactlyve (optional)
      </p>
      {emailKeys.map(key => (
        <label key={key} className="flex items-start gap-3">
          <input
            type="checkbox"
            autoComplete="off"
            className="mt-0.5 size-5 shrink-0 rounded border-neutral-300 text-primary-600"
            checked={selection?.choices[key] === true}
            onChange={event => toggle(key, event.currentTarget.checked)}
            aria-describedby="email-confirmation"
          />
          {labels[key]}
        </label>
      ))}
      <p
        id="email-confirmation"
        className="text-sm leading-5 text-neutral-600 dark:text-neutral-300"
      >
        If you select an option, we’ll share your account email with AcceptThis to record your
        choices. You may need to confirm by email. You can{' '}
        <a
          href="/privacy#privacy-requests"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline"
        >
          withdraw your choices
        </a>{' '}
        at any time.
        {days > 0 && ` Your choices expire after ${days} days.`}{' '}
        <a
          href={policyPath('privacy', privacy)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline"
        >
          Privacy Notice (version {privacy})
        </a>
        <EmailMeasurement />
      </p>
    </fieldset>
  );
}
