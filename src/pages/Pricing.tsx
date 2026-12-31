import { useEffect } from 'react';
import { ArrowRight, Check, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BILLING_EMAIL } from '../components/constants/contact';
import { useAuth } from '../context/AuthContext';
import MainLayout from '../layouts/MainLayout';
import { plans } from '../marketing/plans';

export default function Pricing() {
  const { user, refreshProfile } = useAuth();
  useEffect(() => {
    if (user?.id) void refreshProfile({ ifStale: true });
  }, [user?.id, refreshProfile]);
  return (
    <MainLayout>
      <section className="page-width py-12 sm:py-16">
        <header className="mx-auto mb-10 max-w-3xl text-center">
          <h1 className="marketing-title">
            Start free.{' '}
            <span className="text-primary-600 dark:text-primary-400">Compare plans.</span>
          </h1>
          <p className="marketing-intro mx-auto max-w-2xl">
            Send your first three messages for free. Ask us to activate a larger plan or add a
            one-off message. Prices are indicative. We take no payments on this site.
          </p>
        </header>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          {plans.map(plan => (
            <article
              className={
                'card flex flex-col rounded-3xl p-6 lg:px-4 xl:px-6 ' +
                (plan.available ? 'border-primary-400 ring-1 ring-primary-400' : '')
              }
              key={plan.name}
            >
              <p
                className={
                  plan.available
                    ? 'text-sm font-bold text-primary-700 dark:text-primary-300'
                    : 'text-sm font-semibold text-neutral-600 dark:text-neutral-300'
                }
              >
                {user?.planId === plan.id
                  ? 'Your plan'
                  : plan.available
                    ? 'Available now'
                    : 'By request'}
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight">{plan.name}</h2>
              <p className="mt-2 text-sm leading-5 text-neutral-600 sm:min-h-10 dark:text-neutral-300">
                {plan.use}
              </p>
              <p className="mt-6 flex flex-wrap items-baseline gap-x-2">
                <strong className="text-4xl font-extrabold tracking-[-.055em]">{plan.price}</strong>
                <span className="text-sm text-neutral-600 dark:text-neutral-300">
                  {plan.period}
                </span>
              </p>
              <ul className="my-6 flex-1 space-y-3 border-t border-neutral-200 pt-5 text-sm font-medium dark:border-neutral-700">
                {[plan.messages, plan.reactions, plan.perMessage + ' reactions per message'].map(
                  feature => (
                    <li className="flex gap-2" key={feature}>
                      <Check
                        className="mt-0.5 shrink-0 text-primary-600 dark:text-primary-300"
                        size={16}
                        aria-hidden="true"
                      />
                      {feature}
                    </li>
                  )
                )}
              </ul>
              {user?.planId === plan.id && !plan.available ? (
                <Link className="btn btn-ink w-full rounded-full" to="/profile">
                  View usage
                </Link>
              ) : plan.available ? (
                <Link className="btn btn-primary w-full rounded-full" to="/create">
                  {user ? 'Create a message' : 'Start for free'}
                  <ArrowRight aria-hidden="true" size={16} />
                </Link>
              ) : (
                <>
                  <Link
                    className="btn btn-outline w-full rounded-full"
                    to={'/pricing/request/' + plan.id}
                    aria-label={plan.id === 'special-occasion' ? 'Request credit for Special Occasion' : undefined}
                  >
                    {plan.id === 'special-occasion' ? 'Request credit' : 'Request ' + plan.name}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <a
                    className="mt-3 inline-flex items-center justify-center gap-2 text-sm font-bold underline underline-offset-2"
                    aria-label={'Enquire by email about ' + plan.name}
                    href={
                      'mailto:' + BILLING_EMAIL + '?subject=' +
                      encodeURIComponent('Reactlyve ' + plan.name + ' enquiry') +
                      '&body=' +
                      encodeURIComponent(
                        'Hi Reactlyve, I’m interested in ' +
                          plan.name +
                          ' access. Could you confirm the price and how to get started?'
                      )
                    }
                  >
                    <Mail size={15} aria-hidden="true" /> Enquire by email
                  </a>
                </>
              )}
            </article>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-neutral-600 dark:text-neutral-300">
          To request a paid plan or credit, sign in and review the{' '}
          <Link to="/subscription-terms" className="font-bold underline underline-offset-2">
            Subscription Terms
          </Link>{' '}
          before emailing us. For a quote or questions, email{' '}
          <a href={'mailto:' + BILLING_EMAIL} className="font-bold underline underline-offset-2">
            {BILLING_EMAIL}
          </a>
          .
        </p>
        <div className="mx-auto mt-14 grid max-w-4xl gap-8 border-t border-neutral-200 pt-10 sm:grid-cols-2 dark:border-neutral-700">
          <div>
            <h2 className="text-xl font-bold">What’s included for free?</h2>
            <p className="mt-2 leading-relaxed text-neutral-600 dark:text-neutral-300">
              Add a photo or video, choose a reusable or one-time link and save reactions from your
              dashboard. The Free allowance is fixed. Plus and Creator allowances reset monthly. A Special
              Occasion credit gives one message its own allowance of ten reactions.{' '}
              {user && (
                <Link className="underline" to="/profile">
                  Check your limits
                </Link>
              )}
            </p>
          </div>
          <div>
            <h2 className="text-xl font-bold">Do recipients pay?</h2>
            <p className="mt-2 leading-relaxed text-neutral-600 dark:text-neutral-300">
              No. They don’t need an account. To see your surprise they agree to record video and
              audio. Their first take sends to you automatically.{' '}
              <Link to="/#faq" className="font-bold underline underline-offset-2">
                Read the FAQ
              </Link>
            </p>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}
