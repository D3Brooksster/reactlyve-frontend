import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { planLabel } from '../../marketing/plans';

export default function GuestBanner() {
  const { user } = useAuth();
  if (!user || (user.role !== 'guest' && !user.specialOccasionCredits)) return null;

  return (
    <aside className="bg-primary-50 px-4 py-2.5 text-center text-sm text-primary-900 dark:bg-primary-950 dark:text-primary-100">
      <Link to="/profile" className="font-bold underline underline-offset-2">
        {planLabel(user.planId)} plan
      </Link>
      {' · '}
      {user.maxMessagesPerMonth ?? 'Unlimited'} messages and{' '}
      {user.maxReactionsPerMonth ?? 'unlimited'} reactions
      {' · '}
      {user.maxReactionsPerMessage ?? 'Unlimited'} reactions per message
      {!!user.specialOccasionCredits && (
        <> · Special Occasion credits {user.specialOccasionCredits}</>
      )}
      {' · '}
      <Link to="/pricing" className="font-bold underline underline-offset-2">
        Compare plans
      </Link>
    </aside>
  );
}
