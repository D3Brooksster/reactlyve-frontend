import { useEffect, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  type Invitation,
  type InvitationResult,
  claimReminderReview,
  loadInvitation,
  respondToInvitation,
} from '../../services/emailInvitation';
import { policyPath } from '../../utils/policyLinks';
import { ACCEPTTHIS_PREFERENCES_URL } from '../constants/acceptThis';
import Button from '../common/Button';
import EmailMeasurement from '../common/EmailMeasurement';
import Modal from '../common/Modal';

const outcome: Record<InvitationResult, string> = {
  confirmed: 'You’re signed up for personalised reminders. You can unsubscribe at any time.',
  requested:
    'Check your inbox. Follow the link within 15 minutes and confirm your choice to start receiving reminders.',
  unchanged:
    'Your existing choices haven’t changed. You can review them in the AcceptThis preference centre.',
  unavailable:
    'We couldn’t confirm whether your choice was saved. Check your preferences in AcceptThis.',
};

function editingOrDeciding() {
  return (
    document.querySelector('[aria-modal="true"], dialog[open]') ||
    document.activeElement?.matches(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
    )
  );
}

// AcceptThis displays the cookie prompt inside its own shadow root. Wait for
// the prompt to close regardless of the choice, including rejection.
function whenReady(show: () => void) {
  let done = false;
  const observer = new MutationObserver(check);
  function stop() {
    done = true;
    observer.disconnect();
    document.removeEventListener('focusout', afterFocus);
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('acceptthis:ready', check);
  }
  function afterFocus() {
    queueMicrotask(check);
  }
  function check() {
    if (done) return;
    const banner = document.querySelector('[data-acceptthis]')?.shadowRoot;
    if (
      document.hidden ||
      editingOrDeciding() ||
      banner?.querySelector('[role="dialog"], dialog[open]')
    ) {
      const options = {
        childList: true,
        subtree: true,
        attributeFilter: ['aria-modal', 'open', 'role'],
      };
      observer.observe(document.body, options);
      if (banner) observer.observe(banner, options);
      return;
    }
    stop();
    show();
  }
  document.addEventListener('focusout', afterFocus);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('acceptthis:ready', check);
  check();
  return stop;
}

function ReviewPrompt({ privacy, close }: { privacy: number; close: () => void }) {
  return (
    <Modal
      isOpen
      size="lg"
      title="Your personalised reminders are paused"
      onClose={close}
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={close}>
            Dismiss
          </Button>
          <a
            className="btn btn-primary"
            href={ACCEPTTHIS_PREFERENCES_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={close}
          >
            Review email preferences
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      }
    >
      <div className="space-y-3 text-sm leading-6">
        <p>
          You previously chose personalised reminders. We’ve updated our{' '}
          <a
            href={policyPath('privacy', privacy)}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline underline-offset-2"
          >
            Privacy Notice (version {privacy})<span className="sr-only"> (opens in a new tab)</span>
          </a>{' '}
          and paused those emails. Your reaction alerts are separate.
        </p>
        <p>
          To restart reminders, verify your account email in AcceptThis, choose personalised
          reminders and save your preferences. Opening the preference centre won’t change them.
        </p>
        <p>
          Dismiss this message to leave reminders paused. You can review your choices later in
          Profile under Marketing emails.
        </p>
        <EmailMeasurement />
      </div>
    </Modal>
  );
}

export default function EmailInvitation() {
  const lookup = useRef<Promise<Invitation | null>>();
  const decided = useRef(false);
  const [form, setForm] = useState<Invitation | null>(null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<InvitationResult>();
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    let active = true;
    let cancel: (() => void) | undefined;
    lookup.current ??= loadInvitation();
    void lookup.current.then(invitation => {
      if (!active || !invitation) return;
      if ('review' in invitation) {
        cancel = whenReady(() => {
          void claimReminderReview(invitation).then(claimed => {
            // A new editor or dialog may have opened during the request.
            if (active && claimed) cancel = whenReady(() => setForm(invitation));
          });
        });
        return;
      }
      if (!editingOrDeciding()) setForm(invitation);
    });
    return () => {
      active = false;
      cancel?.();
    };
  }, []);

  function close() {
    setClosed(true);
    if (decided.current) return;
    decided.current = true;
    void respondToInvitation({ action: 'dismiss' }).then(status => {
      if (status !== 'dismissed') {
        toast.error('We couldn’t save your dismissal. You may see this again at sign-in.');
      }
    });
  }

  async function subscribe() {
    if (!form || 'review' in form || !checked || decided.current) return;
    decided.current = true;
    setSaving(true);
    const status = await respondToInvitation({
      action: 'subscribe',
      form: form.form,
      privacy: form.privacy,
      reminders: true,
    });
    setResult(status === 'dismissed' ? 'unchanged' : status);
    setSaving(false);
  }

  if (!form || closed) return null;
  if ('review' in form)
    return <ReviewPrompt privacy={form.privacy} close={() => setClosed(true)} />;
  return (
    <Modal
      isOpen
      size="lg"
      title={result ? 'Personalised reminders' : 'Ideas for your next surprise'}
      onClose={close}
      footer={
        result ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <div className="grid w-full gap-2 sm:grid-cols-2">
            <Button variant="outline" onClick={close} disabled={saving}>
              No thanks
            </Button>
            <Button onClick={() => void subscribe()} disabled={!checked} isLoading={saving}>
              {saving ? 'Saving…' : 'Save my choice'}
            </Button>
          </div>
        )
      }
    >
      {result ? (
        <div role="status" className="space-y-3">
          <p>{outcome[result]}</p>
          <a
            href={ACCEPTTHIS_PREFERENCES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block font-semibold underline underline-offset-2"
          >
            Manage contact preferences
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      ) : (
        <>
          <div
            id="reminder-purpose"
            className="flex items-start gap-3 rounded-xl bg-primary-50 p-4 text-sm leading-6 text-primary-950 dark:bg-primary-950 dark:text-primary-100"
          >
            <Mail size={20} className="mt-0.5 shrink-0" aria-hidden />
            <p>
              A week after you receive your first video reaction, we can email you an idea for your
              next surprise. We’ll skip it if you’ve already created another one.
            </p>
          </div>
          <label className="mt-5 flex cursor-pointer items-start gap-3 font-semibold">
            <input
              type="checkbox"
              autoComplete="off"
              checked={checked}
              disabled={saving}
              onChange={event => setChecked(event.currentTarget.checked)}
              aria-describedby="reminder-purpose reminder-details"
              className="mt-0.5 size-5 shrink-0 rounded border-neutral-300 text-primary-600"
            />
            {form.label}
          </label>
          <p
            id="reminder-details"
            className="mt-3 text-sm leading-5 text-neutral-600 dark:text-neutral-300"
          >
            If you opt in, we’ll share your account email with AcceptThis to record your choice. If
            you’ve made a choice before, you can update it in AcceptThis. Unsubscribe any time in
            your profile or in the email.
            {form.days > 0 && ` Your choice expires after ${form.days} days.`}{' '}
            <a
              href={policyPath('privacy', form.privacy)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline underline-offset-2"
            >
              Privacy Notice (version {form.privacy})
            </a>
            <EmailMeasurement />
          </p>
        </>
      )}
    </Modal>
  );
}
