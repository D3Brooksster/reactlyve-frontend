import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link, unstable_usePrompt as usePrompt } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { Clock3, Gift, RefreshCw, Send, Video } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import toast from 'react-hot-toast';
import WebcamRecorder from './WebcamRecorder';
import ReactionReview, { type UploadStatus } from './ReactionReview';
import RecipientError from './RecipientError';
import Button from '../common/Button';
import Input from '../common/Input';
import RecordingBorder from '../common/RecordingBorder';
import VideoPlayer from '../dashboard/VideoPlayer';
import type { Message } from '../../types/message';
import { normalizeMessage } from '../../utils/normalizeKeys';
import { reactionsApi, repliesApi } from '../../services/api';
import { getTransformedCloudinaryUrl } from '../../utils/mediaHelpers';
import { MESSAGE_ERRORS, REACTION_ERRORS } from '../constants/errorMessages';
import { useRetryAfter } from '../../hooks/useRetryAfter';
import { newSession, reactionSessionKey, readSession, saveSession } from './reactionSessions';

type RecordedReaction = { id: string; blob: Blob; interrupted: boolean };

const MAX_RETRIES = 3;
const COUNTDOWN_SECONDS = 5;

interface MessageViewerProps {
  message: Message;
  linkId: string;
  passcode?: string;
}

const MessageViewer = ({ message, linkId, passcode }: MessageViewerProps) => {
  const sessionKey = reactionSessionKey(message.id, linkId);
  const [alreadyStarted, setAlreadyStarted] = useState(() => !!readSession(sessionKey)?.started);
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState<RecordedReaction | null>(null);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>('uploading');
  const captured = useRef(false);
  const startInFlight = useRef(false);
  const initInFlight = useRef(false);
  const uploadInFlight = useRef(false);
  const normalizedMessage = normalizeMessage(message);
  const [reactionId, setReactionId] = useState<string | null>(null);
  const [interruptedBeforeReveal, setInterruptedBeforeReveal] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [mediaError, setMediaError] = useState(false);
  const [readyMediaUrl, setReadyMediaUrl] = useState('');
  const [mediaRetryCount, setMediaRetryCount] = useState(0);

  const [isStarting, setIsStarting] = useState(false);
  const { retryLabel, handleRateLimit } = useRetryAfter();
  const [previewEnabled, setPreviewEnabled] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const countdownComplete = !!reactionId;
  const preparationFailed = useCallback(() => {
    if (initInFlight.current) return;
    startInFlight.current = false;
    setIsStarting(false);
    setConsent(false);
    setPreviewEnabled(false);
    setCameraReady(false);
    setSessionError('We couldn’t check your camera and mic. Your link hasn’t been used. Try again here or open it in Safari on iPhone or Chrome on Android.');
  }, []);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [isWebcamRecording, setIsWebcamRecording] = useState(false);
  const duration = normalizedMessage.reaction_length || 15;
  const senderName = message.sender?.name || 'the sender';

  const formattedDate = message.createdAt && Number.isFinite(Date.parse(message.createdAt))
    ? formatDistanceToNow(new Date(message.createdAt), { addSuffix: true })
    : '';

  const mediaType = normalizedMessage.mediaType;
  const originalUrl =
    mediaType === 'image'
      ? normalizedMessage.imageUrl
      : mediaType === 'video'
        ? normalizedMessage.videoUrl
        : undefined;
  const mediaUrl = useMemo(() => {
    if (!originalUrl) return '';
    const url = getTransformedCloudinaryUrl(originalUrl, normalizedMessage.fileSizeInBytes || 0);
    if (!mediaRetryCount) return url;
    // A video fragment (e.g. #t=5) stays in the browser. Put the retry in the request.
    const [requestUrl] = url.split('#', 1);
    const separator = requestUrl.includes('?') ? '&' : '?';
    return `${requestUrl}${separator}retry=${mediaRetryCount}${url.slice(requestUrl.length)}`;
  }, [originalUrl, normalizedMessage.fileSizeInBytes, mediaRetryCount]);
  const hasAttachment = mediaType === 'image' || mediaType === 'video';
  const waitingForMedia = hasAttachment && !!mediaUrl && readyMediaUrl !== mediaUrl && !mediaError;
  const mediaUnavailable = hasAttachment && (!mediaUrl || mediaError || waitingForMedia);

  // Reuse the same request if React replays the effect. After the countdown
  // the displayed attachment owns loading and error handling.
  const preloadRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  useEffect(() => {
    if (
      alreadyStarted ||
      !mediaUrl ||
      normalizedMessage.moderationStatus === 'rejected' ||
      countdownComplete ||
      mediaError
    ) {
      preloadRef.current = null;
      return;
    }

    const media =
      preloadRef.current ?? (mediaType === 'image' ? new Image() : document.createElement('video'));
    preloadRef.current = media;
    const timeout = window.setTimeout(() => setMediaError(true), 30000);
    const ready = () => {
      window.clearTimeout(timeout);
      setReadyMediaUrl(mediaUrl);
    };
    if (media instanceof HTMLVideoElement) {
      media.muted = true;
      media.playsInline = true;
      media.preload = 'auto';
      media.oncanplay = ready;
    } else {
      media.onload = ready;
    }
    media.onerror = () => setMediaError(true);
    if (media.getAttribute('src') !== mediaUrl) media.src = mediaUrl;
    return () => {
      window.clearTimeout(timeout);
      media.onload = null;
      media.oncanplay = null;
      media.onerror = null;
    };
  }, [alreadyStarted, mediaUrl, mediaType, normalizedMessage.moderationStatus, countdownComplete, mediaError]);

  const handleMediaError = useCallback(() => setMediaError(true), []);
  const retryMedia = () => {
    if (!mediaError || mediaRetryCount >= MAX_RETRIES) return;
    setMediaRetryCount(mediaRetryCount + 1);
    setMediaError(false);
  };

  const unfinished = isStarting || (!!reactionId && uploadStatus !== 'confirmed');
  usePrompt({
    when: unfinished,
    message: 'Leaving may interrupt your reaction. Once the message opens you can’t record again. Leave anyway?',
  });

  useEffect(() => {
    if (!unfinished) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [unfinished]);

  const uploadReaction = useCallback(async (take: RecordedReaction) => {
    if (uploadInFlight.current) return;
    uploadInFlight.current = true;
    setUploadStatus('uploading');
    try {
      const response = await reactionsApi.uploadVideoToReaction(take.id, take.blob);
      if (response.data?.success !== true) throw new Error('Reaction upload unconfirmed');
      setUploadStatus('confirmed');
      toast.success('Reaction uploaded successfully');
    } catch {
      setUploadStatus('failed');
    } finally {
      uploadInFlight.current = false;
    }
  }, []);

  const handleReactionComplete = useCallback(
    (blob: Blob, interrupted: boolean) => {
      if (!reactionId || captured.current) return;
      captured.current = true;
      const take = { id: reactionId, blob, interrupted };
      setRecording(take);
      void uploadReaction(take);
    },
    [reactionId, uploadReaction]
  );

  const handleSendReply = async () => {
    const text = replyText.trim();
    if (!text || !reactionId) return;
    setIsSendingReply(true);
    setReplyError(null);

    try {
      await repliesApi.sendText(reactionId, text);
      setReplyText('');
      toast.success('Reply sent successfully');
    } catch {
      setReplyError('Failed to send reply. Please try again.');
    } finally {
      setIsSendingReply(false);
    }
  };

  const canStart =
    consent && cameraReady && recipientName.trim() &&
    !isStarting && !reactionId && !mediaUnavailable && !retryLabel;

  const handleStartReaction = () => {
    if (!canStart || startInFlight.current) return;
    startInFlight.current = true;
    setSessionError(null);
    setIsStarting(true);
  };

  // Only the real recorder's native start event can reach this point, after
  // the disposable check and countdown. Never reveal on a rejected init.
  const claimReaction = async (stillRecording: () => boolean) => {
    if (!startInFlight.current || initInFlight.current || reactionId) return;
    if (!consent || !cameraReady || mediaUnavailable) return preparationFailed();

    // Persist only the opaque ID, first-take status and expiry.
    // A lost init response must reuse the same session, even after a reload.
    const session = readSession(sessionKey) ?? newSession(uuidv4());
    if (session.started) {
      startInFlight.current = false;
      setIsStarting(false);
      setAlreadyStarted(true);
      return;
    }
    if (!saveSession(sessionKey, session)) {
      startInFlight.current = false;
      setIsStarting(false);
      setSessionError('Allow site storage to keep this link limited to your first reaction.');
      return;
    }

    initInFlight.current = true;
    try {
      const res = await reactionsApi.init(message.id, session.id, recipientName.trim(), linkId, passcode, true);
      if (!res.data.reactionId) throw new Error('Missing reaction ID');
      saveSession(sessionKey, { ...session, started: true });
      // A late success spends the link, but a clip that ended before the
      // surprise appeared must never be sent as the recipient's reaction.
      if (!stillRecording()) {
        setInterruptedBeforeReveal(true);
        return;
      }
      setReactionId(res.data.reactionId);
    } catch (error) {
      if (!stillRecording()) {
        setConsent(false);
        setCameraReady(false);
        setPreviewEnabled(false);
      }
      if (handleRateLimit(error)) return;
      const response = isAxiosError(error) ? error.response : undefined;
      const detail = String(response?.data?.error ?? '');
      if (response?.status === 409 && response.data?.code === 'REACTION_ALREADY_STARTED') {
        saveSession(sessionKey, { ...session, started: true });
        setAlreadyStarted(true);
      } else if (
        detail.includes('This user can no longer receive reaction at this time (limit reached)') ||
        detail.includes(REACTION_ERRORS.SENDER_MESSAGE_REACTION_LIMIT_REACHED)
      ) {
        setSessionError(REACTION_ERRORS.REACTION_LIMIT_CONTACT_SENDER);
      } else if (
        response?.status === 410 ||
        detail === MESSAGE_ERRORS.LINK_EXPIRED ||
        detail === MESSAGE_ERRORS.ALREADY_VIEWED ||
        /link expired/i.test(detail)
      ) {
        saveSession(sessionKey, null);
        setSessionError(MESSAGE_ERRORS.LINK_EXPIRED);
      } else {
        setSessionError('We couldn’t start your reaction. Check your connection and try again.');
      }
    } finally {
      initInFlight.current = false;
      startInFlight.current = false;
      setIsStarting(false);
    }
  };

  if (interruptedBeforeReveal) {
    return (
      <RecipientError
        title="Recording interrupted"
        description="The recording stopped before the message opened. No video was sent. Please ask the sender for a new link."
      />
    );
  }
  if (alreadyStarted) {
    return (
      <RecipientError
        title="Reaction already started"
        description="You can only react once to this link. If your original tab is still open, return there to review your recording or check its upload."
      />
    );
  }
  if (hasAttachment && normalizedMessage.moderationStatus === 'rejected') {
    return (
      <RecipientError
        title="Message unavailable"
        description="Please contact the sender about this message."
      />
    );
  }
  if (sessionError === REACTION_ERRORS.REACTION_LIMIT_CONTACT_SENDER) {
    return (
      <RecipientError
        title="Reaction limit reached"
        description="The sender can’t receive more reactions right now. Contact them to arrange a new link."
      />
    );
  }
  if (sessionError === MESSAGE_ERRORS.LINK_EXPIRED) {
    return (
      <RecipientError
        title="This link has expired"
        description="Ask the sender for a new link to open this message."
      />
    );
  }

  const renderMediaError = () => (
    <div
      role="alert"
      className="mx-auto mt-4 max-w-md rounded-xl bg-amber-50 p-4 text-center text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200"
    >
      {mediaRetryCount < MAX_RETRIES ? (
        <>
          <p>Couldn’t load the {mediaType}.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={retryMedia}
            className="mt-2"
            leftIcon={<RefreshCw size={16} />}
          >
            Retry
          </Button>
        </>
      ) : (
        <p>
          Couldn’t load the {mediaType} after {MAX_RETRIES} retries. Please contact the sender.
        </p>
      )}
    </div>
  );

  const renderMessageContent = () => (
    <article
      className="card mx-auto w-full max-w-2xl [overflow-wrap:anywhere] sm:p-8"
      onPlayCapture={event => {
        for (const video of event.currentTarget.querySelectorAll('video')) {
          if (video !== event.target && !video.paused) video.pause();
        }
      }}
    >
      <h1 className="sr-only">Your message</h1>
      {message.sender && (
        <div className="mb-4 flex items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-100 font-bold text-primary-700 dark:bg-primary-900 dark:text-primary-200">
            {message.sender.picture ? (
              <img src={message.sender.picture} alt="" className="h-full w-full object-cover" />
            ) : (
              message.sender.name?.charAt(0).toUpperCase()
            )}
          </div>
          <div>
            <p className="font-semibold text-neutral-900 dark:text-white">{message.sender.name}</p>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">{formattedDate}</p>
          </div>
        </div>
      )}

      {message.content && (
        <p className="text-lg leading-relaxed whitespace-pre-wrap text-neutral-900 dark:text-white">
          {message.content}
        </p>
      )}

      {mediaError
        ? renderMediaError()
        : mediaUrl && (
            <div className="mt-4 overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-800">
              {mediaType === 'image' ? (
                <img
                  key={mediaUrl}
                  src={mediaUrl}
                  alt="Message attachment"
                  className="max-h-[65dvh] w-full object-contain"
                  onError={handleMediaError}
                />
              ) : (
                <VideoPlayer
                  key={mediaUrl}
                  src={mediaUrl}
                  poster={normalizedMessage.thumbnailUrl || undefined}
                  className="w-full object-contain"
                  autoPlay={countdownComplete}
                  onError={handleMediaError}
                />
              )}
            </div>
          )}

      {recording?.interrupted && (
        <p role="status" className="mt-4 text-sm">
          Recording stopped early. Your reaction contains only the part captured before the interruption.
        </p>
      )}
      {recording && (
        <ReactionReview
          recording={recording.blob}
          uploadStatus={uploadStatus}
          retryUpload={() => void uploadReaction(recording)}
        />
      )}
      {uploadStatus === 'confirmed' && (
        <section className="mt-6 border-t border-neutral-200 pt-5 dark:border-neutral-700">
          <h2 className="mb-3 text-lg font-bold tracking-tight text-neutral-900 dark:text-white">
            <label htmlFor="reply">Reply to {senderName}</label>
          </h2>
          <textarea
            id="reply"
            aria-describedby="reply-count"
            value={replyText}
            onChange={event => setReplyText(event.target.value)}
            placeholder="Write a reply…"
            className="input block min-h-24 w-full resize-y rounded-xl p-3"
            rows={3}
            maxLength={500}
            disabled={isSendingReply}
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <p
              id="reply-count"
              className="text-sm tabular-nums text-neutral-600 dark:text-neutral-300"
            >
              {replyText.length}/500<span className="sr-only"> characters</span>
            </p>
            <Button
              onClick={handleSendReply}
              disabled={!replyText.trim() || !reactionId}
              isLoading={isSendingReply}
              leftIcon={<Send size={16} />}
            >
              Send reply
            </Button>
          </div>
          {replyError && (
            <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
              {replyError}
            </p>
          )}
        </section>
      )}
    </article>
  );

  return (
    <>
      <RecordingBorder isVisible={isWebcamRecording} />
      {!recording && (
        <section
          className={
            reactionId
              ? 'sticky top-2 z-20 mx-auto mb-4 w-full max-w-lg text-center'
              : 'card mx-auto w-full max-w-lg text-center sm:p-8'
          }
        >
          {!reactionId && (
            <>
              {!previewEnabled && (
                <div className="mx-auto mb-4 grid size-14 -rotate-6 place-items-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300">
                  <Gift size={28} aria-hidden="true" />
                </div>
              )}
              <h1 className="text-2xl font-bold tracking-tight text-balance text-neutral-900 sm:text-3xl dark:text-white">
                {previewEnabled ? 'Ready to react?' : 'You’ve got a surprise!'}
              </h1>
              <p
                id="recording-info"
                className="mt-3 text-pretty text-neutral-600 [overflow-wrap:anywhere] dark:text-neutral-300"
              >
                {previewEnabled ? (
                  <>
                    During the {COUNTDOWN_SECONDS}-second countdown we’ll check a one-second clip
                    on this device and discard it. Then we’ll record {duration} seconds of
                    video and audio and automatically send it to {senderName}.
                  </>
                ) : (
                  <>
                    To open this message, share your first reaction with {senderName}. We’ll record{' '}
                    {duration} seconds of video and audio and send it automatically. You can watch
                    it back, but you can’t re-record or delete it.
                  </>
                )}
              </p>
              {message.onetime && (
                <p className="mt-3 flex items-center justify-center gap-2 text-sm font-medium text-neutral-700 dark:text-neutral-200">
                  <Clock3 size={16} aria-hidden="true" /> This link can only be viewed once.
                </p>
              )}
            </>
          )}

          {previewEnabled && (
            <WebcamRecorder
              onRecordingComplete={handleReactionComplete}
              maxDuration={duration * 1000}
              countdownDuration={COUNTDOWN_SECONDS}
              triggerCountdownSignal={isStarting || !!reactionId}
              committed={!!reactionId}
              onRecordingStarted={claimReaction}
              onPreparationFailed={preparationFailed}
              onRecordingStatusChange={setIsWebcamRecording}
              onReadyChange={setCameraReady}
              onCancel={
                !reactionId && !isStarting
                  ? () => {
                      setCameraReady(false);
                      setConsent(false);
                      setPreviewEnabled(false);
                    }
                  : undefined
              }
            />
          )}

          {!reactionId && (
            <>
              {waitingForMedia && (
                <p role="status" className="mt-3 text-sm">
                  Loading the {mediaType}…
                </p>
              )}
              {hasAttachment && !mediaUrl && (
                <p role="alert" className="mt-3 text-sm">
                  The {mediaType} is unavailable.
                </p>
              )}
              {mediaError && renderMediaError()}
              {!previewEnabled ? (
                <>
                  {sessionError && (
                    <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
                      {sessionError}
                    </p>
                  )}
                  <Button
                    className="mt-6"
                    size="lg"
                    aria-describedby="recording-info preview-info"
                    fullWidth
                    leftIcon={<Video size={20} />}
                    onClick={() => { setSessionError(null); setPreviewEnabled(true); }}
                  >
                    Enable camera and mic
                  </Button>
                  <p
                    id="preview-info"
                    className="mt-3 text-sm text-neutral-600 dark:text-neutral-300"
                  >
                    You’ll see a preview before you start recording.
                  </p>
                  <Link
                    to="/"
                    className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-neutral-700 hover:underline dark:text-neutral-200"
                  >
                    No thanks
                  </Link>
                </>
              ) : (
                <form
                  className="mt-4 text-left"
                  onSubmit={event => {
                    event.preventDefault();
                    void handleStartReaction();
                  }}
                >
                  <Input
                    label="Say hello with your name"
                    value={recipientName}
                    onChange={event => setRecipientName(event.target.value)}
                    placeholder="Your name"
                    autoComplete="given-name"
                    disabled={isStarting}
                  />
                  <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-5 shrink-0 rounded border-neutral-300 text-primary-600 focus:ring-primary-500 dark:border-neutral-600"
                      required
                      checked={consent}
                      disabled={isStarting}
                      onChange={event => setConsent(event.target.checked)}
                    />
                    <span>
                      I agree to record and automatically send my first reaction. I understand
                      I can’t re-record or delete it.
                    </span>
                  </label>
                  {(sessionError || retryLabel) && (
                    <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
                      {retryLabel ? 'Too many attempts. Please wait before trying again.' : sessionError}
                    </p>
                  )}
                  <Button
                    type="submit"
                    aria-describedby="recording-info"
                    disabled={!canStart}
                    isLoading={isStarting}
                    className="mt-4"
                    fullWidth
                  >
                    {retryLabel || 'Start Reaction'}
                  </Button>
                  {cameraReady && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={isStarting}
                      className="mt-1"
                      fullWidth
                      onClick={() => {
                        setConsent(false);
                        setPreviewEnabled(false);
                        setCameraReady(false);
                      }}
                    >
                      Turn off camera and mic
                    </Button>
                  )}
                </form>
              )}
              <nav
                aria-label="Recording and privacy policies"
                className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400 [&_a]:underline"
              >
                <Link to="/terms" target="_blank" rel="noopener noreferrer">
                  Terms of Use
                </Link>
                <Link to="/acceptable-use" target="_blank" rel="noopener noreferrer">
                  Acceptable Use Policy
                </Link>
                <Link to="/privacy" target="_blank" rel="noopener noreferrer">
                  Privacy Notice
                </Link>
                <Link to="/ai-use" target="_blank" rel="noopener noreferrer">
                  AI Use Notice
                </Link>
                <Link to="/cookie-policy" target="_blank" rel="noopener noreferrer">
                  Cookie Policy
                </Link>
              </nav>
            </>
          )}
        </section>
      )}
      {countdownComplete && renderMessageContent()}
      {uploadStatus === 'confirmed' && (
        <Link
          to="/create"
          className="mt-6 font-semibold text-primary-600 hover:underline dark:text-primary-300"
        >
          Send your own surprise
        </Link>
      )}
    </>
  );
};

export default MessageViewer;
