import { useState, useEffect } from 'react';
import { planLabel } from '../marketing/plans';
import { Link, useNavigate } from 'react-router-dom';
import { UserRound } from 'lucide-react';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import { profileApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../utils/formatters';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import LoadingSpinner from '../components/common/LoadingSpinner';
import PolicyConfirmations from '../components/common/PolicyConfirmations';
import PolicyNavigation from '../components/common/PolicyNavigation';
import { ACCEPTTHIS_PREFERENCES_URL } from '../components/constants/acceptThis';
import DashboardLayout from '../layouts/DashboardLayout';

function Usage({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <dt className="font-semibold">{label}</dt>
        <dd className="tabular-nums text-neutral-600 dark:text-neutral-300">
          {used} / {limit ?? 'Unlimited'}
        </dd>
      </div>
      {limit != null && limit > 0 && (
        <div
          aria-hidden
          className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-700"
        >
          <div
            className="h-full rounded-full bg-primary-600 dark:bg-primary-400"
            style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}

export default function ProfilePage() {
  const [failed, setFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const { user, logout, refreshProfile } = useAuth();
  const profile = failed ? null : user;
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    void refreshProfile({ ifStale: refresh === 0 }).then(success => {
      if (active) {
        setFailed(!success);
        setIsLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [refresh, refreshProfile]);

  const deleteAccount = async () => {
    if (!profile || profile.role === 'guest') return;
    setIsDeleting(true);
    try {
      await profileApi.deleteProfileMe();
      toast.success('Account deleted');
      setConfirm(false);
      await logout({ accountDeleted: true });
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(
        (isAxiosError(err) && err.response?.data?.message) ||
          'Could not delete your account. Please try again.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const picture = profile?.picture || user?.picture;
  const guest = profile?.role === 'guest';
  const fixed =
    profile?.planId === 'free' ||
    (profile?.lastUsageResetDate && new Date(profile.lastUsageResetDate).getUTCFullYear() >= 2999);

  return (
    <DashboardLayout>
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-neutral-900 dark:text-white">
        Your profile
      </h1>
      {isLoading ? (
        <div role="status" className="flex justify-center py-16">
          <LoadingSpinner />
          <span className="sr-only">Loading profile</span>
        </div>
      ) : !profile ? (
        <div role="alert" className="py-12 text-center">
          <p className="mb-4 font-semibold">We couldn’t load your profile.</p>
          <Button variant="outline" onClick={() => setRefresh(value => value + 1)}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            <section className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-7 dark:border-neutral-700 dark:bg-neutral-850">
              <div className="mb-6 flex items-center gap-4">
                {picture ? (
                  <img
                    src={picture}
                    alt=""
                    className="size-16 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span className="grid size-16 shrink-0 place-items-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/30 dark:text-primary-300">
                    <UserRound size={28} aria-hidden />
                  </span>
                )}
                <div className="min-w-0 break-words">
                  <h2 className="text-xl font-bold tracking-tight">{profile.name || user?.name}</h2>
                  <p className="text-sm text-neutral-600 dark:text-neutral-300">
                    {profile.email || user?.email}
                  </p>
                </div>
              </div>
              <dl className="space-y-4 text-sm">
                {[
                  ['Role', profile.role],
                  [
                    'Last sign-in',
                    profile.lastLogin ? formatDateTime(profile.lastLogin) : 'Unavailable',
                  ],
                  ['User ID', profile.id],
                ].map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[5.5rem_1fr] gap-3">
                    <dt className="font-semibold">{label}</dt>
                    <dd className="min-w-0 break-words text-neutral-600 dark:text-neutral-300">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-7 dark:border-neutral-700 dark:bg-neutral-850">
              <h2 className="mb-5 text-xl font-bold tracking-tight">
                {planLabel(profile.planId)} plan
              </h2>
              <dl className="space-y-5">
                <Usage
                  label="Messages"
                  used={profile.currentMessagesThisMonth ?? 0}
                  limit={profile.maxMessagesPerMonth}
                />
                <Usage
                  label="Reactions received"
                  used={profile.reactionsReceivedThisMonth ?? 0}
                  limit={profile.maxReactionsPerMonth}
                />
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <dt className="font-semibold">Reactions per new message</dt>
                  <dd>{profile.maxReactionsPerMessage ?? 'Unlimited'}</dd>
                </div>
              </dl>
              <p className="mt-5 text-sm text-neutral-600 dark:text-neutral-400">
                {fixed
                  ? 'This allowance does not reset each month.'
                  : 'Usage resets at the start of each calendar month.'}{' '}
                <Link to="/pricing" className="font-bold underline underline-offset-2">
                  Compare plans
                </Link>
              </p>
              <div className="mt-5 border-t border-neutral-200 pt-4 text-sm dark:border-neutral-700">
                <p className="font-semibold">
                  Special Occasion credits · {profile.specialOccasionCredits ?? 0}
                </p>
                <p className="mt-1 text-neutral-600 dark:text-neutral-300">
                  Each adds one message with up to ten reactions, separate from your plan.
                </p>
                {!!profile.specialOccasionCredits && (
                  <Link className="mt-2 inline-block font-bold underline" to="/create">
                    Create a surprise
                  </Link>
                )}
              </div>
            </section>
          </div>

          <section className="mt-6 border-t border-neutral-200 pt-5 dark:border-neutral-700">
            <h2 className="mb-3 font-semibold">Account policies</h2>
            <PolicyNavigation placement="profile" />
            {profile.policyReview && profile.policyReview !== 'current' && (
              <Link className="mt-2 inline-block underline" to="/dashboard">
                Review the policies needed to continue
              </Link>
            )}
          </section>
          {!profile.policyReview && <PolicyConfirmations />}

          {!guest && (
            <section className="mt-6 border-t border-neutral-200 pt-5 dark:border-neutral-700">
              <h2 className="font-semibold">Contact preferences</h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
                Verify your email with AcceptThis to change your choices or unsubscribe.
              </p>
              <a
                className="mt-2 inline-block text-sm font-semibold underline underline-offset-2"
                href={ACCEPTTHIS_PREFERENCES_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Manage contact preferences
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </section>
          )}

          <section className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-6 dark:border-neutral-700">
            <div>
              <h2 className="font-semibold">Account deletion</h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
                {guest ? (
                  <>
                    To delete your guest account, email{' '}
                    <a className="underline" href="mailto:support@reactlyve.com">
                      support@reactlyve.com
                    </a>
                    .
                  </>
                ) : (
                  'Deleting your account permanently removes your messages, reactions and replies.'
                )}
              </p>
            </div>
            {!guest && (
              <Button variant="outline" onClick={() => setConfirm(true)}>
                Delete account
              </Button>
            )}
          </section>

          <Modal
            isOpen={confirm}
            onClose={() => {
              if (!isDeleting) setConfirm(false);
            }}
            title="Delete your account?"
            footer={
              <>
                <Button variant="outline" onClick={() => setConfirm(false)} disabled={isDeleting}>
                  Cancel
                </Button>
                <Button variant="danger" onClick={deleteAccount} isLoading={isDeleting}>
                  Delete account
                </Button>
              </>
            }
          >
            <p className="text-sm text-neutral-700 dark:text-neutral-300">
              Your account and all your messages, reactions and replies will be permanently deleted.
              This can’t be undone.
            </p>
          </Modal>
        </>
      )}
    </DashboardLayout>
  );
}
