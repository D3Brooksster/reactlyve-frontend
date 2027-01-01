import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import GoogleAuthButton from '../components/auth/GoogleAuthButton';
import AgreementCheckbox, { AgreementDisclosure } from '../components/common/AgreementCheckbox';
import Button from '../components/common/Button';
import SignupEmailChoices from '../components/common/SignupEmailChoices';
import { ACCEPTTHIS_PREFERENCES_URL } from '../components/constants/acceptThis';
import { AUTH_ROUTES } from '../components/constants/apiRoutes';
import MainLayout from '../layouts/MainLayout';
import { policyPath, policyTitles } from '../utils/policyLinks';
import type { SignupPreferences } from '../utils/signupPreferences';

type Kind = 'terms' | 'acceptable';
type Policy = { kind: Kind; version: number; emailRequired?: true };
type SignupDetails = { challenge: string; policies: Policy[]; approved?: Policy[] };

const marketingMessages = {
  requested:
    'Check your inbox for a link from AcceptThis. Confirm your email choices within 15 minutes.',
  unchanged:
    'Your signup didn’t change your email preferences. You can review them in the preference centre.',
  unavailable:
    'We couldn’t verify whether your email choices were saved. You can check them in the preference centre.',
};

function validDetails(data: SignupDetails, mode: 'prepare' | 'signup' | 'review') {
  if (!Array.isArray(data?.policies)) return false;
  if (data.approved !== undefined && (mode !== 'signup' || !Array.isArray(data.approved)))
    return false;
  const all = [...data.policies, ...(data.approved ?? [])];
  return (
    typeof data.challenge === 'string' &&
    data.challenge.length > 0 &&
    all.length > 0 &&
    (mode === 'review' || all.some(policy => policy?.kind === 'terms')) &&
    new Set(all.map(policy => policy?.kind)).size === all.length &&
    all.every(
      policy =>
        (policy?.kind === 'terms' || policy?.kind === 'acceptable') &&
        (policy.emailRequired === undefined || policy.emailRequired === true) &&
        Object.keys(policy).every(key => ['kind', 'version', 'emailRequired'].includes(key)) &&
        Number.isSafeInteger(policy.version) &&
        policy.version > 0
    )
  );
}

function RequiredAgreements({
  policies,
  checked,
  onChange,
  disabled,
  reviewing,
}: {
  policies: Policy[];
  checked: Kind[];
  onChange: (kinds: Kind[]) => void;
  disabled: boolean;
  reviewing: boolean;
}) {
  const disclosure = useId();
  if (!policies.length) return null;
  const shared = policies.every(p => p.emailRequired === policies[0].emailRequired);
  return (
    <fieldset className="my-5 min-w-0 space-y-4" disabled={disabled}>
      <legend className="mb-2 font-bold">
        {reviewing
          ? 'Review the policies you haven’t accepted yet'
          : 'Required to create an account'}
      </legend>
      {policies.map(policy => (
        <AgreementCheckbox
          key={policy.kind}
          {...policy}
          describedBy={shared ? disclosure : undefined}
          checked={checked.includes(policy.kind)}
          onChange={agreed =>
            onChange(
              agreed ? [...checked, policy.kind] : checked.filter(key => key !== policy.kind)
            )
          }
        />
      ))}
      {shared && <AgreementDisclosure id={disclosure} emailRequired={policies[0].emailRequired} />}
    </fieldset>
  );
}

interface AccountAgreementsProps {
  onReviewed?: () => Promise<boolean>;
  location?: Pick<Location, 'replace'>;
}

export default function Signup(props: AccountAgreementsProps) {
  return (
    <MainLayout className="flex items-center justify-center px-4 py-10">
      <section className="card w-full max-w-lg sm:px-10 sm:py-10">
        <AgreementForm {...props} />
      </section>
    </MainLayout>
  );
}

export function AgreementForm({
  onReviewed,
  onPrepared,
  signingIn = false,
  location = window.location,
}: AccountAgreementsProps & { onPrepared?: (attempt: string) => void; signingIn?: boolean }) {
  const reviewing = !!onReviewed;
  const mode = reviewing ? 'review' : onPrepared ? 'prepare' : 'signup';
  const endpoint = reviewing
    ? AUTH_ROUTES.AGREEMENTS
    : onPrepared
      ? `${AUTH_ROUTES.SIGNUP}/prepare`
      : AUTH_ROUTES.SIGNUP;
  const submission = useRef<AbortController>();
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
        if (!validDetails(data, mode)) throw new Error();
        // A reload can change the version or email disclosure for the same policy kind.
        setChecked([]);
        setPreferences(undefined);
        setDetails(data);
      } catch {
        if (!controller.signal.aborted)
          setError('We couldn’t load the current policies. Please try again.');
      }
    }
    void load();
    return () => {
      controller.abort();
      submission.current?.abort();
    };
  }, [attempt, endpoint, onReviewed, mode]);

  const agreed = details?.policies.every(policy => checked.includes(policy.kind));
  async function finish(action: 'submit' | 'cancel') {
    if (
      marketingStatus ||
      pending ||
      signingIn ||
      !details ||
      (action === 'submit' && !agreed) ||
      (mode !== 'signup' && action === 'cancel')
    )
      return;
    setPending(action);
    setError('');
    const selection = action === 'submit' && mode === 'signup' ? preferences : undefined;
    const controller = new AbortController();
    submission.current = controller;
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
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (controller.signal.aborted) return;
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
      if (controller.signal.aborted) return;
      if (result.success !== true) throw new Error();
      if (onPrepared) {
        if (typeof result.attempt !== 'string' || !/^[a-f0-9]{32}$/.test(result.attempt))
          throw new Error();
        onPrepared(result.attempt);
        return;
      }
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
      if (controller.signal.aborted) return;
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
    <>
      {!onPrepared && (
        <>
          <img className="mb-5" width="48" height="48" alt="" src="/reactlyve.svg" />
          <h1 className="text-3xl font-extrabold">
            {marketingStatus
              ? 'Your account is ready'
              : reviewing
                ? 'Review our policies'
                : 'Create your Reactlyve account'}
          </h1>
        </>
      )}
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
          {details.approved?.length ? (
            <div className="my-5 space-y-2 text-sm">
              <p className="font-bold">Already agreed for this signup</p>
              {details.approved.map(({ kind, version }) => (
                <a
                  key={kind}
                  className="block w-fit underline"
                  href={policyPath(kind, version)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {policyTitles[kind]} · Version {version}
                </a>
              ))}
            </div>
          ) : null}
          <RequiredAgreements
            policies={details.policies}
            checked={checked}
            onChange={setChecked}
            disabled={!!pending || signingIn}
            reviewing={reviewing}
          />
          {!onPrepared && (
            <p className="my-5 text-sm leading-6 text-neutral-600 dark:text-neutral-300">
              AcceptThis records each agreement. We keep the receipts with your account. Read our{' '}
              <Link
                to="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline"
              >
                Privacy Notice
              </Link>
              .
            </p>
          )}
          {mode === 'signup' && (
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
          {onPrepared ? (
            <GoogleAuthButton isLoading={!!pending || signingIn} disabled={!agreed} />
          ) : (
            <Button
              type="submit"
              fullWidth
              disabled={!agreed || !!pending}
              isLoading={pending === 'submit'}
            >
              {reviewing ? 'Accept and continue' : 'Create account'}
            </Button>
          )}
          {mode === 'signup' && (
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
          {mode === 'signup' && (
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
    </>
  );
}
