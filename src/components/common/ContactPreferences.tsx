import { useEffect, useId, useState } from 'react';
import EmailMeasurement from './EmailMeasurement';
import { type EmailPreferences, profileApi } from '../../services/api';
import { ACCEPTTHIS_PREFERENCES_URL } from '../constants/acceptThis';

function valid(data: EmailPreferences) {
  return (
    typeof data?.available === 'boolean' &&
    typeof data.reactionReady === 'boolean' &&
    typeof data.marketingSuppressed === 'boolean'
  );
}

export default function ContactPreferences({ afterCreation = false }: { afterCreation?: boolean }) {
  const [settings, setSettings] = useState<EmailPreferences | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<
    'loading' | 'loadError' | 'idle' | 'saving' | 'saved' | 'error' | 'stopping' | 'stopError'
  >('loading');
  const description = useId();
  const stopDescription = useId();
  const busy = status === 'saving' || status === 'stopping';

  useEffect(() => {
    const controller = new AbortController();
    void profileApi
      .getEmailPreferences(controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (!valid(data)) {
          setStatus('loadError');
          return;
        }
        setSettings(data);
        setStatus('idle');
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('loadError');
      });
    return () => controller.abort();
  }, [attempt]);

  async function save(checked: boolean) {
    setStatus('saving');
    try {
      const { data } = await profileApi.setReactionEmail(checked);
      if (!valid(data) || data.reactionReady !== checked) {
        setStatus('error');
        return;
      }
      setSettings(data);
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  }

  async function stopMarketing() {
    setStatus('stopping');
    try {
      const { data } = await profileApi.stopMarketingEmails();
      if (!valid(data) || !data.marketingSuppressed) {
        setStatus('stopError');
        return;
      }
      setSettings(data);
      setStatus('idle');
    } catch {
      setStatus('stopError');
    }
  }

  if (afterCreation && !settings?.available) return null;
  // Keep withdrawal available in Profile even while sending is paused.
  const canWithdraw = !afterCreation && settings?.reactionReady;

  return (
    <div className={afterCreation ? 'py-5 text-sm' : 'my-3 text-sm'}>
      {settings?.available && (
        <>
          <label className="flex cursor-pointer items-start gap-3 font-semibold">
            <input
              type="checkbox"
              autoComplete="off"
              className="size-5 shrink-0 rounded border-neutral-300 text-primary-600"
              aria-describedby={description}
              checked={settings.reactionReady}
              disabled={busy}
              onChange={event => void save(event.currentTarget.checked)}
            />
            Email me when a reaction is ready to watch
          </label>
          <p id={description} className="mt-1 ml-8 text-neutral-600 dark:text-neutral-300">
            Applies to all your messages.{' '}
            {afterCreation
              ? 'Change this in your profile at any time.'
              : 'This is separate from marketing emails.'}
            <EmailMeasurement />
          </p>
        </>
      )}
      {!settings?.available && canWithdraw && (
        <p>
          Reaction emails are paused.{' '}
          <button
            type="button"
            className="font-semibold underline underline-offset-2"
            disabled={busy}
            onClick={() => void save(false)}
          >
            Turn off reaction emails
          </button>
        </p>
      )}
      <p className={settings?.available ? 'ml-8' : ''} role="status">
        {status === 'loading' && 'Loading email settings…'}
        {status === 'saving' && 'Saving…'}
        {status === 'saved' &&
          (settings?.reactionReady ? 'Reaction emails are on.' : 'Reaction emails are off.')}
      </p>
      {status === 'loadError' && (
        <div>
          <p role="alert" className="text-red-700 dark:text-red-300">
            We couldn’t load your reaction alerts or marketing email settings.
          </p>
          <button
            type="button"
            className="min-h-11 font-semibold underline underline-offset-2"
            onClick={() => {
              setStatus('loading');
              setAttempt(value => value + 1);
            }}
          >
            Retry loading email settings
          </button>
        </div>
      )}
      {status === 'error' && (
        <p role="alert" className="mt-1 text-red-700 dark:text-red-300">
          We couldn’t confirm your change. Please try again.
        </p>
      )}
      {!afterCreation && (
        <div className="mt-4 max-w-2xl">
          <h3 className="font-semibold">Marketing emails</h3>
          <p className="mt-1 text-neutral-600 dark:text-neutral-300">
            Review your choices for news, product updates and personalised reminders in AcceptThis.
            When the form or Privacy Notice changes, earlier permissions pause until you choose again.
            Use your account email to verify your choices.
            {!settings?.available && <EmailMeasurement />}
          </p>
          <a
            className="mt-2 inline-block font-semibold underline underline-offset-2"
            href={ACCEPTTHIS_PREFERENCES_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Manage contact preferences
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          {settings?.marketingSuppressed && (
            <p role="status" className="mt-3 font-medium">
              Marketing emails are blocked for your address. Changing your AcceptThis choices won’t
              restart them.
            </p>
          )}
          {settings && !settings.marketingSuppressed && (
            <div className="mt-4">
              <p id={stopDescription} className="text-neutral-600 dark:text-neutral-300">
                You can block all Reactlyve marketing emails here. This stays in effect even if you
                change your AcceptThis choices. Your reaction alerts are separate.
              </p>
              <button
                type="button"
                aria-describedby={stopDescription}
                className="mt-2 min-h-11 rounded-xl border border-neutral-300 px-4 font-semibold hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-600 dark:hover:bg-neutral-800"
                disabled={busy}
                onClick={() => void stopMarketing()}
              >
                {status === 'stopping' ? 'Stopping marketing emails…' : 'Stop all marketing emails'}
              </button>
              {status === 'stopError' && (
                <p role="alert" className="mt-1 text-red-700 dark:text-red-300">
                  We couldn’t confirm that marketing emails have stopped. Please try again or
                  withdraw your choices in AcceptThis.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
