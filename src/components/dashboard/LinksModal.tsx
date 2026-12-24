import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { messageLinksApi } from '../../services/api';
import type { MessageLink } from '../../types/message';
import Modal from '../common/Modal';
import Button from '../common/Button';
import LinkActions from './LinkActions';

interface LinksModalProps {
  isOpen: boolean;
  onClose: (changed: boolean) => void;
  messageId: string;
  singleUseOnly?: boolean;
  passcode?: string | null;
}

interface LinkData {
  links: MessageLink[];
  singleUseOnly?: boolean;
  stats?: { liveOneTime: number; expiredOneTime: number };
}

export default function LinksModal({
  isOpen,
  onClose,
  messageId,
  singleUseOnly,
  passcode,
}: LinksModalProps) {
  const [data, setData] = useState<LinkData | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<'once' | 'reusable' | 'delete' | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const oneTimeOnly = singleUseOnly || data?.singleUseOnly;

  const fetchLinks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await messageLinksApi.list(messageId);
      setData({
        links: res.data.links ?? [],
        stats: res.data.stats,
        singleUseOnly: res.data.singleUseOnly,
      });
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [messageId]);

  useEffect(() => {
    if (isOpen) {
      setDeleting(null);
      setChanged(false);
      fetchLinks();
    }
  }, [isOpen, fetchLinks]);

  const create = async (once: boolean) => {
    if (!data || (oneTimeOnly && !once)) return;
    setPending(once ? 'once' : 'reusable');
    try {
      await messageLinksApi.create(messageId, once);
      setChanged(true);
      toast.success('Link created');
      await fetchLinks();
    } catch {
      toast.error('Could not create a link. Please try again.');
    } finally {
      setPending(null);
    }
  };

  const deleteLink = async (id: string) => {
    setPending('delete');
    try {
      await messageLinksApi.delete(id);
      setDeleting(null);
      setChanged(true);
      toast.success('Link deleted');
      await fetchLinks();
    } catch {
      toast.error('Could not delete this link. Please try again.');
    } finally {
      setPending(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!pending) onClose(changed);
      }}
      title="Manage links"
      size="xl"
    >
      {data && !loading && (
        <>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            {oneTimeOnly
              ? 'One-time only. Send each person a separate link. Each link works for one reaction.'
              : 'Each one-time link works for one reaction. A reusable link can be opened again.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              disabled={!!pending || !!deleting}
              onClick={() => create(true)}
              isLoading={pending === 'once'}
              size="sm"
              leftIcon={<Plus size={16} aria-hidden />}
            >
              Create one-time link
            </Button>
            {!oneTimeOnly && (
              <Button
                variant="outline"
                disabled={!!pending || !!deleting}
                onClick={() => create(false)}
                isLoading={pending === 'reusable'}
                size="sm"
                leftIcon={<Plus size={16} aria-hidden />}
              >
                Create reusable link
              </Button>
            )}
          </div>
        </>
      )}
      {loading ? (
        <p role="status" className="mt-5 text-sm">
          Loading links…
        </p>
      ) : !data ? (
        <div role="alert" className="mt-5 text-sm">
          Couldn’t load your links.{' '}
          <button className="underline" onClick={fetchLinks}>
            Try again
          </button>
        </div>
      ) : data.links.length === 0 ? (
        <p className="mt-5 text-sm">No links yet. Create one to share this message.</p>
      ) : (
        <>
          {data.stats && (
            <p className="mt-5 text-sm text-neutral-600 dark:text-neutral-300">
              {data.stats.liveOneTime ?? 0} active one-time links · {data.stats.expiredOneTime ?? 0}{' '}
              used
            </p>
          )}
          <ul className="mt-4 space-y-3">
            {data.links.map((link, index) => {
              const url = `${window.location.origin}/view/${encodeURIComponent(link.id)}`;
              const expired = link.onetime && (link.linkViewed ?? link.viewed);
              const unavailable = expired || (oneTimeOnly && !link.onetime);
              const remove = (
                <button
                  className="ml-auto grid size-10 shrink-0 place-items-center rounded-lg text-neutral-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 dark:text-neutral-300 dark:hover:bg-red-950"
                  disabled={!!pending || !!deleting}
                  aria-label={`Delete link ${index + 1}`}
                  title="Delete link"
                  onClick={() => setDeleting(link.id)}
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              );
              return (
                <li
                  key={link.id}
                  aria-labelledby={`link-heading-${link.id}`}
                  className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-700"
                >
                  <h3 id={`link-heading-${link.id}`} className="mb-2 text-sm font-semibold">
                    {link.onetime
                      ? `One-time link ${index + 1} · ${expired ? 'Used' : 'Active'}`
                      : `Reusable link ${index + 1}`}
                  </h3>
                  {deleting === link.id ? (
                    <div>
                      <p className="mb-3 break-all text-sm">{url}</p>
                      <p className="mb-3 text-sm" role="alert">
                        Delete this link? Anyone using it will lose access.
                      </p>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!!pending}
                          onClick={() => setDeleting(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          isLoading={pending === 'delete'}
                          onClick={() => deleteLink(link.id)}
                        >
                          Delete link
                        </Button>
                      </div>
                    </div>
                  ) : unavailable ? (
                    <div className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300">
                      <span className="break-all">{url}</span>
                      {remove}
                    </div>
                  ) : (
                    <LinkActions url={url} passcode={passcode}>
                      {remove}
                    </LinkActions>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
}
