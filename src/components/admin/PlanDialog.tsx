import { type Dispatch, useState } from 'react';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import { plans } from '../../marketing/plans';
import { adminApi } from '../../services/api';
import type { User } from '../../types/user';
import { normalizeUser } from '../../utils/normalizeKeys';
import Button from '../common/Button';
import Modal from '../common/Modal';

interface PlanDialogProps {
  user: User;
  onUpdate: Dispatch<User>;
  onClose: () => void;
}

export default function PlanDialog({ user, onUpdate, onClose }: PlanDialogProps) {
  const [choice, setChoice] = useState<(typeof plans)[number]>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const credits = user.specialOccasionCredits;
  const grant = choice?.id === 'special-occasion';
  const paidActivation = choice && !choice.available && !(user.planId === 'creator' && choice.id === 'plus');

  async function save() {
    if (saving || !choice || choice.id === user.planId) return;
    setSaving(true);
    setError('');
    try {
      if (grant && credits == null) {
        setError('Reload the account to check its current credit balance.');
        return;
      }
      const { data } = await adminApi.updateUserPlan(
        user.id,
        choice.id === 'special-occasion'
          ? { plan: choice.id, expectedCredits: credits ?? 0 }
          : { plan: choice.id }
      );
      const updated = normalizeUser(data.user);
      if (
        updated?.id !== user.id ||
        (grant
          ? updated.specialOccasionCredits !== (credits ?? 0) + 1
          : updated.planId !== choice.id)
      ) {
        setError('Could not confirm the change. Refresh the account before trying again.');
        return;
      }
      onUpdate(updated);
      toast.success(grant ? 'Special Occasion credit added' : choice.name + ' plan assigned');
      onClose();
    } catch (err) {
      const code = isAxiosError(err) ? err.response?.data?.code : undefined;
      if (code === 'SUBSCRIPTION_AGREEMENT_REQUIRED') {
        setError(
          'Ask the customer to sign in and accept the current Subscription Terms at ' +
            'https://reactlyve.com/pricing/request/' + choice.id + ' before activation.'
        );
      } else if (code === 'SUBSCRIPTION_AGREEMENT_UNAVAILABLE') {
        setError('We couldn’t verify the Subscription Terms. Try again later.');
      } else if (grant && isAxiosError(err) && err.response?.status === 409) {
        // Never retry a credit grant automatically when another request changed the balance.
        setChoice(undefined);
        const reloadMessage = 'The balance changed. Reload the page to check it before trying again.';
        try {
          const { data } = await adminApi.getUserDetails(user.id);
          const latest = normalizeUser(data);
          if (latest?.id !== user.id) {
            setError(reloadMessage);
            return;
          }
          onUpdate(latest);
          setError(
            'The credit balance changed. Review the updated balance before adding a credit.'
          );
        } catch {
          setError(reloadMessage);
        }
      } else {
        setError('Could not confirm the change. Refresh the account before trying again.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={() => {
        if (!saving) onClose();
      }}
      size="lg"
      title="Manage plan"
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!choice || choice.id === user.planId} isLoading={saving} onClick={save}>
            {grant ? 'Add 1 credit' : choice ? 'Assign ' + choice.name : 'Assign plan'}
          </Button>
        </>
      }
    >
      <p className="break-words font-semibold">
        {user.name} · {user.email}
      </p>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
        {user.planId === 'custom' && 'Custom limits · '}
        Unused Special Occasion credits · {credits ?? 'Unavailable'}
      </p>
      <fieldset className="mt-5 space-y-2" disabled={saving}>
        <legend className="mb-1 text-sm font-semibold">
          Choose a plan or add a one-off credit
        </legend>
        {plans.map(plan => {
          const current = user.planId === plan.id;
          const oneOff = plan.id === 'special-occasion';
          return (
            <label
              key={plan.id}
              className={
                'flex items-center gap-3 rounded-xl border p-3 ' +
                (choice?.id === plan.id
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-950'
                  : 'border-neutral-200 dark:border-neutral-700') +
                (current ? '' : ' cursor-pointer')
              }
            >
              <input
                type="radio"
                name="assignment"
                value={plan.id}
                checked={choice?.id === plan.id}
                disabled={current || (oneOff && credits == null)}
                onChange={() => {
                  setChoice(plan);
                  setError('');
                }}
                className="size-4 shrink-0 text-primary-600 focus:ring-primary-500"
              />
              <span>
                <span className="block font-bold">
                  {plan.name}
                  {current ? ' · Current plan' : oneOff ? ' · Add-on' : ''}
                </span>
                <span className="block text-sm text-neutral-600 dark:text-neutral-300">
                  {plan.messages} · {plan.reactions}
                  {!oneOff && ' · ' + plan.perMessage + ' per message'}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>
      <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-300" aria-live="polite">
        {grant
          ? 'Adds one extra message with up to ten reactions. Their current plan stays in place.'
          : 'Assigning a plan replaces the current limits. Current usage carries over. Credits and role stay the same.'}{' '}
        {paidActivation &&
          'Confirm the order by email. The customer must accept the current Subscription Terms before activation. '}
        No payment will be taken.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm break-words text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </Modal>
  );
}
