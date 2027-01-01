import { useEffect, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  type Invitation,
  type InvitationResult,
  loadInvitation,
  respondToInvitation,
} from '../../services/emailInvitation';
import { policyPath } from '../../utils/policyLinks';
import { ACCEPTTHIS_PREFERENCES_URL } from '../constants/acceptThis';
import Button from '../common/Button';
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
    lookup.current ??= loadInvitation();
    void lookup.current.then(invitation => {
      // Never cover a decision or an editor the member has already opened.
      if (!active || !invitation || document.querySelector('[aria-modal="true"], dialog[open]'))
        return;
      if (document.activeElement?.matches('input, textarea, [contenteditable="true"]')) return;
      setForm(invitation);
    });
    return () => {
      active = false;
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
    if (!form || !checked || decided.current) return;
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
          </p>
        </>
      )}
    </Modal>
  );
}
