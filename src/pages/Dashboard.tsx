import { useEffect, useState } from 'react';
import { Eye, MessageCircle, Percent, RefreshCw, Smile } from 'lucide-react';
import toast from 'react-hot-toast';
import { MESSAGE_ROUTES } from '../components/constants/apiRoutes';
import type { MessageWithReactions } from '../types/message';
import DashboardLayout from '../layouts/DashboardLayout';
import MessageList from '../components/dashboard/MessageList';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';
import api, { messagesApi } from '../services/api';
import { resourceUnavailable } from '../utils/resourceUnavailable';

const pageSize = 20;

interface DashboardData {
  messages: MessageWithReactions[];
  stats: {
    totalMessages: number;
    totalReactions: number;
    viewRate: string;
    reactionRate: string;
  };
}

const percent = (value: string) => {
  const rate = parseFloat(value);
  return Number.isFinite(rate) ? `${Math.round(rate)}%` : '—';
};

function Overview({ stats }: Pick<DashboardData, 'stats'>) {
  const metrics = [
    { label: 'Messages', value: stats.totalMessages, icon: MessageCircle },
    { label: 'View rate', value: percent(stats.viewRate), icon: Eye },
    { label: 'Reactions', value: stats.totalReactions, icon: Smile },
    { label: 'Reaction rate', value: percent(stats.reactionRate), icon: Percent },
  ];

  return (
    <dl className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-200 sm:grid-cols-4 dark:border-neutral-700 dark:bg-neutral-700">
      {metrics.map(({ label, value, icon: Icon }) => (
        <div key={label} className="bg-white p-4 sm:p-5 lg:px-7 dark:bg-neutral-850">
          <dt className="flex items-center gap-2 text-sm font-medium text-neutral-600 dark:text-neutral-300">
            <Icon
              className="shrink-0 text-primary-600 dark:text-primary-400"
              size={17}
              aria-hidden
            />
            {label}
          </dt>
          <dd className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-neutral-900 sm:text-3xl dark:text-white">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<(DashboardData & { page: number }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState<MessageWithReactions | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    api
      .get<DashboardData>(`${MESSAGE_ROUTES.GET_ALL}?page=${page}&limit=${pageSize}`)
      .then(({ data }) => {
        if (!active) return;
        const lastPage = Math.max(1, Math.ceil(data.stats.totalMessages / pageSize));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setData({ ...data, page });
      })
      .catch(error => {
        if (!active) return;
        if (resourceUnavailable(error)) setData(null);
        setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, refresh]);

  const confirmDeleteMessage = async () => {
    if (!messageToDelete) return;
    setDeleting(true);
    try {
      await messagesApi.delete(messageToDelete.id);
      setMessageToDelete(null);
      toast.success('Message deleted');
      if (data?.messages.length === 1 && page > 1) {
        setData(null);
        setPage(page - 1);
      } else {
        setData(current => current && {
          ...current,
          messages: current.messages.filter(message => message.id !== messageToDelete.id),
          stats: { ...current.stats, totalMessages: current.stats.totalMessages - 1 },
        });
        setRefresh(value => value + 1);
      }
    } catch {
      toast.error('Could not delete this message. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const pages = Math.ceil((data?.stats.totalMessages ?? 0) / pageSize);
  const current = data?.page === page ? data : null;
  const closeDialog = () => {
    if (!deleting) setMessageToDelete(null);
  };

  return (
    <DashboardLayout>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-white">
          Dashboard
        </h1>
        {data && (!failed || current) && (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw size={16} aria-hidden />}
            isLoading={loading}
            onClick={() => setRefresh(value => value + 1)}
          >
            Refresh
          </Button>
        )}
      </div>
      {failed && !current ? (
        <div
          role="alert"
          className="rounded-2xl border border-neutral-200 bg-white px-5 py-12 text-center dark:border-neutral-700 dark:bg-neutral-850"
        >
          <p className="mb-4 font-semibold">We couldn’t load your messages.</p>
          <Button variant="outline" onClick={() => setRefresh(value => value + 1)}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          {failed && <p role="alert" className="mb-4">Couldn’t refresh. Showing your last results.</p>}
          {data && data.stats.totalMessages > 0 && <Overview stats={data.stats} />}
          <MessageList
            key={page}
            messages={current?.messages ?? []}
            onDeleteMessage={setMessageToDelete}
            loading={!current}
            refreshing={loading}
          />
          {pages > 1 && (
            <nav
              aria-label="Message pages"
              className="mt-5 flex items-center justify-between gap-2 text-sm"
            >
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPage(page - 1)}
                disabled={loading || page <= 1}
              >
                Previous
              </Button>
              <span aria-live="polite" className="text-neutral-600 dark:text-neutral-300">
                Page {page} of {pages}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPage(page + 1)}
                disabled={loading || page >= pages}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}

      <Modal
        isOpen={!!messageToDelete}
        onClose={closeDialog}
        title="Delete this message?"
        size="sm"
        footer={
          <>
            <Button variant="outline" disabled={deleting} onClick={closeDialog}>
              Cancel
            </Button>
            <Button variant="danger" isLoading={deleting} onClick={confirmDeleteMessage}>
              Delete message
            </Button>
          </>
        }
      >
        {messageToDelete?.content && (
          <p className="mb-3 line-clamp-2 break-words font-medium">“{messageToDelete.content}”</p>
        )}
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          This permanently deletes the message and all its reactions.
        </p>
      </Modal>
    </DashboardLayout>
  );
}
