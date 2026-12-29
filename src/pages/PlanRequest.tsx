import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle, Mail } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import AgreementCheckbox from '../components/common/AgreementCheckbox';
import Button from '../components/common/Button';
import { AUTH_ROUTES } from '../components/constants/apiRoutes';
import { BILLING_EMAIL } from '../components/constants/contact';
import MainLayout from '../layouts/MainLayout';
import { plans } from '../marketing/plans';
import { policyPath } from '../utils/policyLinks';

type Subscription = { kind: 'subscription'; version: number; emailRequired?: true };
type Review =
  | { status: 'review'; challenge: string; policy: Subscription }
  | { status: 'accepted'; version: number }
  | { status: 'expired' }
  | { status: 'error'; message: string };

const endpoint = AUTH_ROUTES.SUBSCRIPTION_AGREEMENT;
const validVersion = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

// A saved receipt applies to this edition of the terms across all paid options.
// Neither a checked box nor an unconfirmed response is enough to proceed.
async function readReview(response: Response, submittedVersion?: number): Promise<Review> {
  if (response.status === 401) return { status: 'expired' };
  if (response.status === 428) {
    window.dispatchEvent(new Event('reactlyve:policy-review'));
    return {
      status: 'error',
      message: 'Reload the Subscription Terms after reviewing your account policies.',
    };
  }
  if (response.status === 409 || response.status === 400) {
    return {
      status: 'error',
      message: 'Your session or the terms changed. Review the latest version.',
    };
  }
  if (!response.ok) throw new Error();
  const data = await response.json();
  if (data?.current === true && validVersion(data.version)) {
    if (submittedVersion !== undefined && data.version !== submittedVersion) throw new Error();
    return { status: 'accepted', version: data.version };
  }
  const policy = data?.policies?.[0];
  if (
    submittedVersion !== undefined ||
    typeof data?.challenge !== 'string' ||
    !data.challenge ||
    !Array.isArray(data.policies) ||
    data.policies.length !== 1 ||
    policy?.kind !== 'subscription' ||
    !validVersion(policy.version) ||
    (policy.emailRequired !== undefined && policy.emailRequired !== true) ||
    !Object.keys(policy).every(key => ['kind', 'version', 'emailRequired'].includes(key))
  )
    throw new Error();
  return { status: 'review', challenge: data.challenge, policy };
}

export default function PlanRequest() {
  const { planId } = useParams();
  const plan = plans.find(item => item.id === planId && !item.available);
  if (!plan) return <Navigate to="/pricing" replace />;

  return (
    <MainLayout className="px-4 py-10 sm:py-16">
      <section className="mx-auto max-w-lg">
        <Link to="/pricing" className="inline-flex items-center gap-2 text-sm font-bold">
          <ArrowLeft size={16} aria-hidden="true" /> Compare plans
        </Link>
        <div className="card mt-5 sm:p-9">
          <h1 className="text-3xl font-extrabold">Request {plan.name}</h1>
          <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">
            <strong>
              {plan.price} {plan.period}
            </strong>{' '}
            · {plan.messages} · {plan.reactions}
          </p>
          <p className="mt-4 leading-relaxed">
            Prices are indicative. Confirming the terms or opening an email draft places no order
            and makes no charge. We’ll send a written offer for you to agree separately before
            activation.
          </p>
          <div className="mt-6 border-t border-neutral-200 pt-6 dark:border-neutral-700">
            <SubscriptionReview key={plan.id} plan={plan} />
          </div>
        </div>
      </section>
    </MainLayout>
  );
}

function SubscriptionReview({ plan }: { plan: (typeof plans)[number] }) {
  const [review, setReview] = useState<Review>();
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const response = await fetch(endpoint, {
          credentials: 'include',
          cache: 'no-store',
          signal,
        });
        if (signal.aborted) return;
        const next = await readReview(response);
        if (!signal.aborted) setReview(next);
      } catch {
        if (!signal.aborted) {
          setReview({
            status: 'error',
            message: 'We couldn’t load the current Subscription Terms.',
          });
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  async function confirm() {
    if (saving || !checked || review?.status !== 'review') return;
    setSaving(true);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challenge: review.challenge,
          agreements: [{ ...review.policy, agreed: true }],
        }),
      });
      setReview(await readReview(response, review.policy.version));
    } catch {
      setReview({
        status: 'error',
        message: 'We couldn’t verify your agreement. Reload to check its status.',
      });
    } finally {
      setChecked(false);
      setSaving(false);
    }
  }

  if (!review) return <p role="status">Checking your Subscription Terms…</p>;
  if (review.status === 'expired') {
    const path = '/pricing/request/' + plan.id;
    return (
      <p role="alert">
        Your session has expired.{' '}
        <a href={'/login?redirect=' + encodeURIComponent(path)} className="font-bold underline">
          Sign in again
        </a>
      </p>
    );
  }
  if (review.status === 'error') {
    return (
      <>
        <p role="alert">{review.message}</p>
        <Button
          className="mt-4"
          onClick={() => {
            setReview(undefined);
            setAttempt(n => n + 1);
          }}
        >
          Reload terms
        </Button>
      </>
    );
  }
  if (review.status === 'accepted') {
    const subject = 'Reactlyve ' + plan.name + ' request';
    const body = `Hi Reactlyve, please send me a written offer for ${plan.name}. I’ve accepted version ${review.version} of the Subscription Terms on my account.`;
    return (
      <>
        <p role="status" className="flex items-center gap-2 font-bold">
          <CheckCircle
            className="shrink-0 text-primary-600 dark:text-primary-300"
            size={20}
            aria-hidden="true"
          />
          <span>
            Subscription Terms accepted ·{' '}
            <a
              href={policyPath('subscription', review.version)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
              aria-label={`Read Subscription Terms, version ${review.version} (opens in a new tab)`}
            >
              Version {review.version}
            </a>
          </span>
        </p>
        <p className="mt-3 text-sm leading-6 text-neutral-600 dark:text-neutral-300">
          Send your request to {BILLING_EMAIL} from your account email. The button opens a draft for
          you to review and send.
        </p>
        <a
          className="btn btn-primary mt-5 w-full"
          href={`mailto:${BILLING_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
        >
          <Mail aria-hidden="true" size={18} /> Open email draft
        </a>
      </>
    );
  }
  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        void confirm();
      }}
    >
      <fieldset disabled={saving}>
        <legend className="mb-4 font-bold">Review the terms before you email us</legend>
        <AgreementCheckbox {...review.policy} checked={checked} onChange={setChecked} />
      </fieldset>
      <p className="my-5 text-sm leading-6 text-neutral-600 dark:text-neutral-300">
        AcceptThis records your agreement and we keep the receipt with your account. Read our{' '}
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
      <Button type="submit" fullWidth disabled={!checked} isLoading={saving}>
        Accept and continue
      </Button>
    </form>
  );
}
