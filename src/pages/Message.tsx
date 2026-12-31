import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Copy, MailOpen, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import DashboardLayout from '../layouts/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { messagesApi, reactionsApi, messageLinksApi } from '../services/api';
import type { MessageWithReactions } from '../types/message';
import type { Reaction } from '../types/reaction';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';
import Input from '../components/common/Input';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { normalizeMessage } from '../utils/normalizeKeys';
import { formatDateTime } from '../utils/formatters';
import { getTransformedCloudinaryUrl } from '../utils/mediaHelpers';
import VideoPlayer from '../components/dashboard/VideoPlayer';
import LinksModal, { type LinkData } from '../components/dashboard/LinksModal';
import { resourceUnavailable } from '../utils/resourceUnavailable';
import { MessageDelivery } from '../components/dashboard/DeliveryStatus';
import { copyText } from '../components/dashboard/clipboard';
import LinkActions from '../components/dashboard/LinkActions';
import MediaReview from '../components/dashboard/MediaReview';
import ReactionContent, { DownloadLink } from '../components/dashboard/ReactionContent';

export default function Message() {
  const { id } = useParams<{ id: string }>();
  return <MessageDetails key={id} id={id ?? ''} />;
}

function MessageDetails({ id }: { id: string }) {
  const navigate = useNavigate();
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteReactionModal, setShowDeleteReactionModal] = useState(false);
  const [reactionToDeleteId, setReactionToDeleteId] = useState<string | null>(null);
  const [isDeletingReaction, setIsDeletingReaction] = useState(false);
  const [showDeleteAllReactionsModal, setShowDeleteAllReactionsModal] = useState(false);
  const [isDeletingAllReactions, setIsDeletingAllReactions] = useState(false);
  const [message, setMessage] = useState<MessageWithReactions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLinksModalOpen, setIsLinksModalOpen] = useState(false);
  const [revokedLink, setRevokedLink] = useState<string | null>(null);
  const [linkStats, setLinkStats] = useState<LinkData['stats']>();
  const links = useRef<{ request: Promise<LinkData>; freshUntil: number } | null>(null);

  // The initial stats and Manage links use the same response. Mutations bypass this snapshot.
  const loadLinks = useCallback((force: boolean) => {
    if (!force && links.current && Date.now() < links.current.freshUntil) {
      return links.current.request;
    }
    const request: Promise<LinkData> = messageLinksApi.list(id)
      .then(({ data }) => {
        if (links.current?.request === request) {
          links.current.freshUntil = Date.now() + 5_000;
          setLinkStats(data.stats);
        }
        return data;
      })
      .catch(error => {
        if (links.current?.request === request) {
          links.current = null;
          setLinkStats(undefined);
        }
        throw error;
      });
    links.current = { request, freshUntil: Infinity };
    return request;
  }, [id]);

  const { user: loggedInUser } = useAuth();
  const isGuestUser = loggedInUser?.role === 'guest';

  // State for Passcode Edit Modal
  const [isPasscodeModalOpen, setIsPasscodeModalOpen] = useState(false);
  const [currentPasscodeValue, setCurrentPasscodeValue] = useState('');
  const [isUpdatingPasscode, setIsUpdatingPasscode] = useState(false);

  // State for Reaction Length Edit Modal
  const [isReactionLengthModalOpen, setIsReactionLengthModalOpen] = useState(false);
  const [currentReactionLengthValue, setCurrentReactionLengthValue] = useState(15); // Default to 15s, will be clamped
  const [isUpdatingReactionLength, setIsUpdatingReactionLength] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);

    messagesApi
      .getById(id)
      .then(({ data }) => {
        if (active) setMessage(normalizeMessage(data));
      })
      .catch(error => {
        if (!active) return;
        if (resourceUnavailable(error)) setMessage(null);
        setError('Failed to load message');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    // Stats are optional. The dialog provides a retry if the list is unavailable.
    void loadLinks(refresh > 0).catch(() => {});

    return () => {
      active = false;
    };
  }, [id, refresh, loadLinks]);

  // Passcode Modal Handlers
  const handleOpenPasscodeModal = () => {
    setCurrentPasscodeValue(message?.passcode || '');
    setIsPasscodeModalOpen(true);
  };

  const handleClosePasscodeModal = () => {
    setIsPasscodeModalOpen(false);
  };

  const passcodeTooShort = currentPasscodeValue.length > 0 && currentPasscodeValue.trim().length < 4;

  const handleSavePasscode = async () => {
    if (!id || !message || passcodeTooShort) return;
    setIsUpdatingPasscode(true);

    const originalPasscode = message?.passcode || '';
    const newPasscode = currentPasscodeValue || null; // Treat empty string as null for backend

    if (newPasscode === originalPasscode || (newPasscode === null && originalPasscode === '')) {
      toast('No changes made');
      setIsUpdatingPasscode(false);
      return;
    }

    const updateData = { passcode: newPasscode };

    try {
      const response = await messagesApi.updateMessageDetails(id, updateData);
      setMessage(
        prev => prev && { ...prev, passcode: response.data?.passcode ?? newPasscode ?? undefined }
      );
      toast.success('Passcode updated');
      handleClosePasscodeModal();
    } catch (err) {
      toast.error('Failed to update passcode');
      console.error('Error updating passcode:', err);
    } finally {
      setIsUpdatingPasscode(false);
    }
  };

  // Reaction Length Modal Handlers
  const handleOpenReactionLengthModal = () => {
    // Ensure value is within 10-30 range, default 15
    const currentLength = message?.reaction_length || 15;
    setCurrentReactionLengthValue(Math.max(10, Math.min(30, currentLength)));
    setIsReactionLengthModalOpen(true);
  };

  const handleCloseReactionLengthModal = () => {
    setIsReactionLengthModalOpen(false);
  };

  const handleSaveReactionLength = async () => {
    if (!id || !message) return;
    setIsUpdatingReactionLength(true);

    // Ensure value is within 10-30 range before saving
    const validatedLength = Math.max(10, Math.min(30, currentReactionLengthValue));

    if (validatedLength === message?.reaction_length) {
      toast('No changes made');
      setIsUpdatingReactionLength(false);
      return;
    }

    const updateData = { reaction_length: validatedLength };

    try {
      const response = await messagesApi.updateMessageDetails(id, updateData);
      setMessage(
        prev =>
          prev && {
            ...prev,
            reaction_length:
              response.data?.reaction_length ?? response.data?.reactionLength ?? validatedLength,
          }
      );
      toast.success('Reaction length updated');
      handleCloseReactionLengthModal();
    } catch (err) {
      toast.error('Failed to update reaction length');
      console.error('Error updating reaction length:', err);
    } finally {
      setIsUpdatingReactionLength(false);
    }
  };

  const handleDeleteMessage = async () => {
    if (!id) return;
    setIsDeleting(true);
    try {
      await messagesApi.delete(id);
      toast.success('Message deleted successfully');
      navigate('/dashboard');
    } catch (err) {
      toast.error('Failed to delete message. Please try again');
      console.error('Error deleting message:', err);
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirmModal(false);
    }
  };

  const handleDeleteSingleReaction = async () => {
    if (!reactionToDeleteId) return;
    setIsDeletingReaction(true);
    try {
      await reactionsApi.deleteReactionById(reactionToDeleteId);
      setMessage(previous => previous && {
        ...previous,
        reactions: previous.reactions.filter(reaction => reaction.id !== reactionToDeleteId),
      });
      setRefresh(value => value + 1);
      toast.success('Reaction deleted successfully');
    } catch (err) {
      toast.error('Failed to delete reaction. Please try again');
      console.error('Error deleting reaction:', err);
    } finally {
      setIsDeletingReaction(false);
      setShowDeleteReactionModal(false);
      setReactionToDeleteId(null);
    }
  };

  const openDeleteReactionModal = (rId: string) => {
    setReactionToDeleteId(rId);
    setShowDeleteReactionModal(true);
  };

  const handleDeleteAllReactions = async () => {
    if (!id) return; // id is the messageId from useParams
    setIsDeletingAllReactions(true);
    try {
      await reactionsApi.deleteAllForMessage(id);
      setMessage(previous => previous && { ...previous, reactions: [] });
      setRefresh(value => value + 1);
      toast.success('All reactions for this message deleted successfully');
    } catch (err) {
      toast.error('Failed to delete all reactions. Please try again');
      console.error('Error deleting all reactions:', err);
    } finally {
      setIsDeletingAllReactions(false);
      setShowDeleteAllReactionsModal(false);
    }
  };

  if (loading && !message) {
    return (
      <DashboardLayout>
        <div className="flex justify-center py-14" role="status">
          <LoadingSpinner />
          <span className="sr-only">Loading message</span>
        </div>
      </DashboardLayout>
    );
  }

  if (!message || !id) {
    return (
      <DashboardLayout>
        <p role="alert" className="mb-4">
          We couldn’t load this message. It may no longer be available.
        </p>
        <Link to="/dashboard" className="font-semibold underline">
          Back to dashboard
        </Link>
      </DashboardLayout>
    );
  }

  const normalized = normalizeMessage(message);
  const reactions: Reaction[] = normalized.reactions;
  const showLimits =
    normalized.reactions_used !== undefined ||
    normalized.reactions_remaining !== undefined ||
    normalized.max_reactions_allowed !== undefined;

  return (
    <DashboardLayout>
      <Link
        to="/dashboard"
        className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-neutral-600 hover:underline dark:text-neutral-300"
      >
        <ArrowLeft size={16} aria-hidden /> Dashboard
      </Link>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-white">
            Message details
          </h1>
          <time
            dateTime={normalized.createdAt}
            className="mt-1 block text-sm text-neutral-600 dark:text-neutral-400"
          >
            {formatDateTime(normalized.createdAt)}
          </time>
          <div className="mt-2 flex" role="status" aria-label="Message delivery">
            <MessageDelivery message={message} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw size={16} aria-hidden />}
            isLoading={loading}
            onClick={() => setRefresh(value => value + 1)}
          >
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowDeleteConfirmModal(true)}
            disabled={isDeleting || loading}
            leftIcon={<Trash2 size={16} aria-hidden />}
          >
            Delete message
          </Button>
        </div>
      </div>

      {error && <p className="mb-4" role="alert">Couldn’t refresh. Showing the last message details.</p>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-neutral-700 dark:bg-neutral-850">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold tracking-tight">
            <MailOpen className="text-primary-600 dark:text-primary-400" size={20} aria-hidden />{' '}
            Your message
          </h2>
          {message.content && (
            <p className="break-words whitespace-pre-wrap text-lg leading-relaxed text-neutral-800 dark:text-neutral-100">
              {message.content}
            </p>
          )}
          {normalized.moderationStatus === 'pending' ||
          normalized.moderationStatus === 'rejected' ||
          normalized.moderationStatus === 'manual_review' ? (
            <div className="mt-4">
              <MediaReview
                key={id}
                status={normalized.moderationStatus}
                details={normalized.moderationDetails}
                requestReview={() => messagesApi.submitForManualReview(id)}
              />
            </div>
          ) : normalized.videoUrl || normalized.imageUrl ? (
            <div className="mt-4">
              {normalized.videoUrl ? (
                <VideoPlayer
                  src={getTransformedCloudinaryUrl(
                    normalized.videoUrl,
                    normalized.fileSizeInBytes || 0
                  )}
                  poster={normalized.thumbnailUrl}
                  className="aspect-video w-full"
                  initialDurationSeconds={message.duration}
                />
              ) : (
                <img
                  src={getTransformedCloudinaryUrl(
                    normalized.imageUrl,
                    normalized.fileSizeInBytes || 0
                  )}
                  alt="Message attachment"
                  className="max-h-[60vh] w-full rounded-xl bg-neutral-50 object-contain dark:bg-neutral-900"
                />
              )}
              {normalized.downloadUrl && (
                <DownloadLink
                  url={normalized.downloadUrl}
                  label={normalized.videoUrl ? 'video' : 'image'}
                />
              )}
            </div>
          ) : null}
        </section>
        <section className="min-w-0 divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white px-5 sm:px-6 dark:divide-neutral-700 dark:border-neutral-700 dark:bg-neutral-850">
          <div className="py-5">
            <h2 className="mb-3 text-lg font-bold tracking-tight">Sharing</h2>
            {message.singleUseOnly && (
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                One-time only. Use Manage links to copy a separate link for each person.
              </p>
            )}
            {!message.singleUseOnly && !message.onetime && normalized.shareableLink && normalized.shareableLink !== revokedLink && (
              <LinkActions url={normalized.shareableLink} passcode={message.passcode} />
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                <h3 className="font-semibold">One-time links</h3>
                {linkStats && (
                  <p className="text-neutral-600 dark:text-neutral-400">
                    {linkStats.liveOneTime ?? 0} active · {linkStats.expiredOneTime ?? 0} used
                  </p>
                )}
              </div>
              <Button variant="outline" size="sm" disabled={loading} onClick={() => setIsLinksModalOpen(true)}>
                Manage links
              </Button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 py-4 text-sm">
            <div className="min-w-0">
              <h3 className="font-semibold">Passcode</h3>
              {message.passcode ? (
                <code className="select-all break-all text-neutral-600 dark:text-neutral-300">
                  {message.passcode}
                </code>
              ) : (
                <span className="text-neutral-600 dark:text-neutral-400">None</span>
              )}
            </div>
            <div className="flex shrink-0">
              {message.passcode && (
                <button
                  className="grid size-10 place-items-center rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-700"
                  aria-label="Copy passcode"
                  title="Copy passcode"
                  onClick={() => copyText(message.passcode!, 'Passcode')}
                >
                  <Copy size={16} aria-hidden />
                </button>
              )}
              <button
                onClick={handleOpenPasscodeModal}
                disabled={loading}
                className="grid size-10 place-items-center rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-700"
                aria-label="Edit passcode"
                title="Edit passcode"
              >
                <Pencil size={16} aria-hidden />
              </button>
            </div>
          </div>
          {typeof normalized.reaction_length === 'number' && (
            <div className="flex items-center justify-between gap-2 py-4 text-sm">
              <div>
                <h3 className="font-semibold">Reaction length</h3>
                <p className="text-neutral-600 dark:text-neutral-400">
                  {normalized.reaction_length} seconds
                </p>
              </div>
              <button
                onClick={handleOpenReactionLengthModal}
                disabled={loading}
                className="grid size-10 place-items-center rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-700"
                aria-label="Edit reaction length"
                title="Edit reaction length"
              >
                <Pencil size={16} aria-hidden />
              </button>
            </div>
          )}
          {showLimits && (
            <div className="py-4 text-sm">
              <h3 className="font-semibold">{normalized.special_occasion_reactions_used != null ? "Special Occasion reactions" : "Reaction slots"}</h3>
              <p className="text-neutral-600 dark:text-neutral-400">
                {normalized.max_reactions_allowed ?? 'Unlimited'}
                {normalized.reactions_used != null && ` · ${normalized.reactions_used} used`}
                {normalized.reactions_remaining != null &&
                  ` · ${normalized.reactions_remaining} left`}
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight">
            Reaction activity
          </h2>
          {reactions.length > 0 && !isGuestUser && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDeleteAllReactionsModal(true)}
              disabled={loading}
              isLoading={isDeletingAllReactions}
            >
              Clear all reactions
            </Button>
          )}
        </div>
        {reactions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-300">
            No reactions yet. Share a link to invite a reaction.
          </p>
        ) : (
          <div className="grid items-start gap-5 md:grid-cols-2">
            {reactions.map(reaction => (
              <article
                key={reaction.id}
                className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 dark:border-neutral-700 dark:bg-neutral-850"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3>
                      <Link
                        to={`/reaction/${reaction.id}`}
                        className="inline-flex max-w-full items-center gap-1.5 font-semibold text-primary-700 hover:underline dark:text-primary-300"
                      >
                        <span className="truncate">{reaction.name || 'Reaction details'}</span>
                        <ArrowUpRight size={16} className="shrink-0" aria-hidden />
                      </Link>
                    </h3>
                    <time
                      dateTime={reaction.createdAt}
                      className="block text-sm text-neutral-600 dark:text-neutral-400"
                    >
                      {formatDateTime(reaction.createdAt)}
                    </time>
                  </div>
                  {!isGuestUser && (
                    <button
                      onClick={() => openDeleteReactionModal(reaction.id)}
                      disabled={isDeletingReaction || loading}
                      className="grid size-10 shrink-0 place-items-center rounded-lg text-neutral-500 hover:bg-red-50 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-red-950 dark:hover:text-red-300"
                      title="Delete reaction"
                      aria-label="Delete reaction"
                    >
                      <Trash2 size={17} aria-hidden />
                    </button>
                  )}
                </div>
                <ReactionContent reaction={reaction} />
              </article>
            ))}
          </div>
        )}
      </section>
      <Modal
        isOpen={showDeleteConfirmModal}
        onClose={() => {
          if (!isDeleting) setShowDeleteConfirmModal(false);
        }}
        title="Delete message"
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setShowDeleteConfirmModal(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleDeleteMessage}
              disabled={isDeleting}
              isLoading={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete message'}
            </Button>
          </>
        }
      >
        <p className="text-neutral-600 dark:text-neutral-300">
          Are you sure you want to delete this message? This action will also delete all associated
          reactions and cannot be undone.
        </p>
      </Modal>
      <Modal
        isOpen={showDeleteReactionModal}
        onClose={() => {
          if (isDeletingReaction) return;
          setShowDeleteReactionModal(false);
          setReactionToDeleteId(null);
        }}
        title="Delete reaction"
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setShowDeleteReactionModal(false);
                setReactionToDeleteId(null);
              }}
              disabled={isDeletingReaction}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleDeleteSingleReaction}
              disabled={isDeletingReaction}
              isLoading={isDeletingReaction}
            >
              {isDeletingReaction ? 'Deleting...' : 'Delete reaction'}
            </Button>
          </>
        }
      >
        <p className="text-neutral-600 dark:text-neutral-300">
          Are you sure you want to delete this specific reaction? This action cannot be undone.
        </p>
      </Modal>
      <Modal
        isOpen={showDeleteAllReactionsModal}
        onClose={() => {
          if (!isDeletingAllReactions) setShowDeleteAllReactionsModal(false);
        }}
        title="Clear all reactions"
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setShowDeleteAllReactionsModal(false)}
              disabled={isDeletingAllReactions}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleDeleteAllReactions}
              disabled={isDeletingAllReactions}
              isLoading={isDeletingAllReactions}
            >
              {isDeletingAllReactions ? 'Clearing...' : 'Clear all'}
            </Button>
          </>
        }
      >
        <p className="text-neutral-600 dark:text-neutral-300">
          Are you sure you want to delete ALL reactions for this message? This action cannot be
          undone.
        </p>
      </Modal>

      {/* Passcode Edit Modal */}
      <Modal
        isOpen={isPasscodeModalOpen}
        onClose={() => { if (!isUpdatingPasscode) handleClosePasscodeModal(); }}
        title="Edit passcode"
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              onClick={handleClosePasscodeModal}
              disabled={isUpdatingPasscode}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSavePasscode}
              disabled={isUpdatingPasscode || passcodeTooShort}
              isLoading={isUpdatingPasscode}
            >
              {isUpdatingPasscode ? 'Saving...' : 'Save passcode'}
            </Button>
          </>
        }
      >
        <Input
          type="text"
          id="passcodeEdit"
          label="Passcode"
          value={currentPasscodeValue}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          disabled={isUpdatingPasscode}
          onChange={event => setCurrentPasscodeValue(event.target.value)}
          helperText="Use at least 4 characters. Clear the field to remove the passcode."
          error={passcodeTooShort ? 'Use at least 4 characters or clear the field.' : undefined}
        />
      </Modal>

      {/* Reaction Length Edit Modal */}
      <Modal
        isOpen={isReactionLengthModalOpen}
        onClose={() => { if (!isUpdatingReactionLength) handleCloseReactionLengthModal(); }}
        title="Edit reaction length"
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              onClick={handleCloseReactionLengthModal}
              disabled={isUpdatingReactionLength}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveReactionLength}
              disabled={isUpdatingReactionLength}
              isLoading={isUpdatingReactionLength}
            >
              {isUpdatingReactionLength ? 'Saving...' : 'Save length'}
            </Button>
          </>
        }
      >
        <div>
          {/* Slider for Reaction Length */}
          <div>
            <label
              htmlFor="reaction_length_modal_slider"
              className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2"
            >
              Maximum length · {currentReactionLengthValue} seconds
            </label>
            <input
              id="reaction_length_modal_slider"
              type="range"
              min="10"
              max="30"
              value={currentReactionLengthValue}
              disabled={isUpdatingReactionLength}
              aria-valuetext={`${currentReactionLengthValue} seconds`}
              className="h-6 w-full cursor-pointer accent-primary-600"
              onChange={e => setCurrentReactionLengthValue(parseInt(e.target.value, 10))}
            />
          </div>
          <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
            Adjust the maximum duration for video reactions (10-30 seconds).
          </p>
        </div>
      </Modal>

      {isLinksModalOpen && (
        <LinksModal
          isOpen
          onClose={() => setIsLinksModalOpen(false)}
          loadLinks={loadLinks}
          shareableLink={message.shareableLink}
          onPrimaryDeleted={setRevokedLink}
          messageId={id}
          singleUseOnly={message.singleUseOnly}
          passcode={message.passcode}
        />
      )}
    </DashboardLayout>
  );
}
