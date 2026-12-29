import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AgreementCheckbox from '../components/common/AgreementCheckbox';
import Button from '../components/common/Button';
import SignupEmailChoices from '../components/common/SignupEmailChoices';
import { ACCEPTTHIS_PREFERENCES_URL } from '../components/constants/acceptThis';
import { AUTH_ROUTES } from '../components/constants/apiRoutes';
import MainLayout from '../layouts/MainLayout';
import type { SignupPreferences } from '../utils/signupPreferences';

type Kind = 'terms' | 'acceptable';
type Policy = { kind: Kind; version: number; emailRequired?: true };
type SignupDetails = { challenge: string; policies: Policy[] };

const marketingMessages = {
  requested:
    'Check your inbox for a link from AcceptThis. Confirm your email choices within 15 minutes.',
  unchanged:
    'Your signup didn’t change your email preferences. You can review them in the preference centre.',
  unavailable:
    'We couldn’t verify whether your email choices were saved. You can check them in the preference centre.',
};

function validDetails(data: SignupDetails, reviewing: boolean) {
  return (
    typeof data?.challenge === 'string' &&
    data.challenge.length > 0 &&
    Array.isArray(data.policies) &&
    data.policies.length > 0 &&
    (reviewing || data.policies.some(policy => policy.kind === 'terms')) &&
    new Set(data.policies.map(policy => policy.kind)).size === data.policies.length &&
    data.policies.every(
      policy =>
        (policy.kind === 'terms' || policy.kind === 'acceptable') &&
        (policy.emailRequired === undefined || policy.emailRequired === true) &&
        Object.keys(policy).every(key => ['kind', 'version', 'emailRequired'].includes(key)) &&
        Number.isSafeInteger(policy.version) &&
        policy.version > 0
    )
  );
}

interface AccountAgreementsProps {
  onReviewed?: () => Promise<boolean>;
  location?: Pick<Location, 'replace'>;
}

export default function AccountAgreements({
  onReviewed,
  location = window.location,
}: AccountAgreementsProps) {
  const reviewing = !!onReviewed;
  const endpoint = reviewing ? AUTH_ROUTES.AGREEMENTS : AUTH_ROUTES.SIGNUP;
  const [details, setDetails] = useState<SignupDetails>();
  const [checked, setChecked] = useState<Kind[]>([]);
  const [preferences, setPreferences] = useState<SignupPreferences>();
  const [marketingStatus, setMarketingStatus] = useState<keyof typeof marketingMessages>();
  const [pending, setPending] = useState<'submit' | 'cancel'>();
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await fetch(endpoint, {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (result.status === 401) {
          setExpired(true);
          return;
        }
        if (!result.ok) throw new Error();
        const data: SignupDetails = await result.json();
        if (controller.signal.aborted) return;
        if (onReviewed && Array.isArray(data?.policies) && data.policies.length === 0) {
          await onReviewed();
          if (!controller.signal.aborted) setError('Please reload to check your account status.');
          return;
        }
        if (!validDetails(data, reviewing)) throw new Error();
        if (!controller.signal.aborted) setDetails(data);
      } catch {
        if (!controller.signal.aborted)
          setError('We couldn’t load the current policies. Please try again.');
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt, endpoint, onReviewed, reviewing]);

  const agreed = details?.policies.every(policy => checked.includes(policy.kind));
  async function finish(action: 'submit' | 'cancel') {
    if (
      marketingStatus ||
      pending ||
      !details ||
      (action === 'submit' && !agreed) ||
      (reviewing && action === 'cancel')
    )
      return;
    setPending(action);
    setError('');
    const selection = action === 'submit' && !reviewing ? preferences : undefined;
    try {
      const body =
        action === 'submit'
          ? {
              challenge: details.challenge,
              agreements: details.policies.map(p => ({ ...p, agreed: true })),
              ...(selection && { preferences: selection }),
            }
          : { challenge: details.challenge };
      const response = await fetch(endpoint, {
        method: action === 'submit' ? 'POST' : 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        setExpired(true);
        return;
      }
      if (response.status === 409 || response.status === 400) {
        setChecked([]);
        setPreferences(undefined);
        setDetails(undefined);
        setError('Your session or a policy has changed. Reload and review the current versions.');
        return;
      }
      if (!response.ok) throw new Error();
      if (action === 'cancel') {
        location.replace('/login');
        return;
      }
      const result = await response.json();
      if (result.success !== true) throw new Error();
      if (onReviewed) {
        setDetails(undefined);
        await onReviewed();
        setError('Please reload to check your account status.');
        return;
      }
      if (selection && result.marketing !== 'confirmed') {
        setMarketingStatus(
          result.marketing === 'requested' || result.marketing === 'unchanged'
            ? result.marketing
            : 'unavailable'
        );
        return;
      }
      // Load the newly issued session before restoring the original destination.
      location.replace('/auth/success');
    } catch {
      if (reviewing) {
        setDetails(undefined);
        setChecked([]);
        setError(
          'We couldn’t verify every agreement. Reload to check which policies still need review.'
        );
        return;
      }
      setError(
        action === 'cancel'
          ? 'We couldn’t cancel signup. Please try again.'
          : 'We couldn’t confirm your signup. Please try again.'
      );
    } finally {
      setPending(undefined);
    }
  }

  return (
    <MainLayout className="flex items-center justify-center px-4 py-14">
      <section className="card w-full max-w-lg sm:px-10 sm:py-10">
        <img className="mb-5" width="48" height="48" alt="" src="/reactlyve.svg" />
        <h1 className="text-3xl font-extrabold">
          {marketingStatus
            ? 'Your account is ready'
            : reviewing
              ? 'Review our policies'
              : 'Create your Reactlyve account'}
        </h1>
        {marketingStatus ? (
          <div className="mt-5 space-y-4">
            <p role="status">{marketingMessages[marketingStatus]}</p>
            <a
              href={ACCEPTTHIS_PREFERENCES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-sm font-semibold underline"
            >
              Open the AcceptThis preference centre
            </a>
            <Button fullWidth onClick={() => location.replace('/auth/success')}>
              Continue to Reactlyve
            </Button>
          </div>
        ) : expired ? (
          <p role="alert" className="mt-4">
            This session has expired.{' '}
            <a className="font-bold underline" href="/login">
              Sign in again
            </a>
          </p>
        ) : details ? (
          <form
            onSubmit={event => {
              event.preventDefault();
              void finish('submit');
            }}
          >
            <fieldset className="my-6 space-y-4" disabled={!!pending}>
              <legend className="mb-2">
                {reviewing
                  ? 'To continue, review the versions you haven’t accepted yet.'
                  : 'Read and accept each policy to create your account.'}
              </legend>
              {details.policies.map(({ kind, version, emailRequired }) => (
                <AgreementCheckbox
                  key={kind}
                  kind={kind}
                  version={version}
                  emailRequired={emailRequired}
                  checked={checked.includes(kind)}
                  onChange={agreed =>
                    setChecked(agreed ? [...checked, kind] : checked.filter(key => key !== kind))
                  }
                />
              ))}
            </fieldset>
            <p className="mb-5 text-sm leading-6 text-neutral-600 dark:text-neutral-300">
              AcceptThis records each agreement when you submit this form. We keep the receipts with
              your account. Read our{' '}
              <Link to="/privacy" target="_blank" className="font-semibold underline">
                Privacy Notice
              </Link>
              .
            </p>
            {!reviewing && (
              <SignupEmailChoices
                key={details.challenge}
                disabled={!!pending}
                selection={preferences}
                onChange={setPreferences}
              />
            )}
            {error && (
              <p role="alert" className="mb-4 text-sm">
                {error}
              </p>
            )}
            <Button
              type="submit"
              fullWidth
              disabled={!agreed || !!pending}
              isLoading={pending === 'submit'}
            >
              {reviewing ? 'Accept and continue' : 'Create account'}
            </Button>
            {!reviewing && (
              <Button
                type="button"
                variant="ghost"
                fullWidth
                className="mt-2"
                disabled={!!pending}
                isLoading={pending === 'cancel'}
                onClick={() => void finish('cancel')}
              >
                Cancel signup
              </Button>
            )}
          </form>
        ) : error ? (
          <div className="mt-5">
            <p role="alert">{error}</p>
            <Button
              className="mt-4"
              onClick={() => {
                setError('');
                setAttempt(n => n + 1);
              }}
            >
              Reload policies
            </Button>
            {!reviewing && (
              <Link className="ml-4 underline" to="/">
                Leave signup
              </Link>
            )}
          </div>
        ) : (
          <p className="mt-5" role="status">
            Loading the current policies…
          </p>
        )}
        {reviewing && (
          <p className="mt-5 text-sm">
            You can still{' '}
            <Link to="/profile" className="font-semibold underline">
              manage or delete your account
            </Link>{' '}
            without accepting.
          </p>
        )}
      </section>
    </MainLayout>
  );
}
