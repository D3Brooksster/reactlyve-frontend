import { useAuth } from '../../context/AuthContext';

export default function GuestBanner() {
  const { user } = useAuth();
  if (user?.role !== 'guest') return null;

  return (
    <aside className="bg-primary-50 px-4 py-2.5 text-center text-sm text-primary-900 dark:bg-primary-950 dark:text-primary-100">
      <strong>Guest plan</strong> · {user.maxMessagesPerMonth ?? 0} messages and{' '}
      {user.maxReactionsPerMonth ?? 0} reactions per month · {user.maxReactionsPerMessage ?? 0}{' '}
      reactions per message.{' '}
      <a href="mailto:support@reactlyve.com" className="font-bold underline underline-offset-2">
        Ask about upgrading
      </a>
    </aside>
  );
}
