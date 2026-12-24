import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link, unstable_usePrompt as usePrompt } from 'react-router-dom';
import { AxiosError } from 'axios';
import WebcamRecorder from './WebcamRecorder';
import PermissionRequest from './PermissionRequest';
import PasscodeEntry from './PasscodeEntry';
import RecordingBorder from '../common/RecordingBorder'; // Import RecordingBorder
import DarkModeToggle from '../common/DarkModeToggle';
import { formatDistanceToNow } from 'date-fns';
import { Message } from '../../types/message';
import { normalizeMessage } from '../../utils/normalizeKeys';
import { reactionsApi, repliesApi } from '../../services/api';
import { v4 as uuidv4 } from 'uuid';
import toast from 'react-hot-toast';
import VideoPlayer from '../dashboard/VideoPlayer'; // Added VideoPlayer import
import { getTransformedCloudinaryUrl } from '../../utils/mediaHelpers';
import { MESSAGE_ERRORS, REACTION_ERRORS } from '../../components/constants/errorMessages';

type PendingReaction = { id: string; blob: Blob };

const MAX_RETRIES = 3;

interface MessageViewerProps {
  message: Message;
  onRecordReply?: (messageId: string, videoBlob: Blob) => Promise<void>;
  onSubmitPasscode: (passcode: string) => Promise<boolean>;
  onSendTextReply?: (messageId: string, text: string) => Promise<void>;
  onInitReactionId?: (id: string) => void;
  linkId?: string;
}

const MessageViewer: React.FC<MessageViewerProps> = ({
  message,
  onRecordReply,
  onSubmitPasscode,
  onSendTextReply,
  onInitReactionId,
  linkId,
}) => {
  const normalizedMessage = normalizeMessage(message);
  const [reactionId, setReactionId] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState<string>('');
  const [mediaError, setMediaError] = useState(false);
  const [readyMediaUrl, setReadyMediaUrl] = useState('');
  const [mediaRetryCount, setMediaRetryCount] = useState(0);
  const [pendingReaction, setPendingReaction] = useState<PendingReaction | null>(null);
  const uploadInFlight = useRef(false);

  const [isStarting, setIsStarting] = useState(false);
  const [isNameSubmitted, setIsNameSubmitted] = useState(false);
  const [triggerCountdown, setTriggerCountdown] = useState(false);
  const [webcamStatusMessage, setWebcamStatusMessage] = useState<string | null>(null);
  const [webcamInlineError, setWebcamInlineError] = useState<string | null>(null);
  const [showRecorder, setShowRecorder] = useState(true);
  const [isReactionRecorded, setIsReactionRecorded] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [passcodeVerified, setPasscodeVerified] = useState(
    message.passcodeVerified || !message.hasPasscode
  );
  const [countdownComplete, setCountdownComplete] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showVideoReply, setShowVideoReply] = useState(false);
  const [isUploadingReply, setIsUploadingReply] = useState(false);
  const [isWebcamRecording, setIsWebcamRecording] = useState(false);

  const formattedDate = message.createdAt
    ? formatDistanceToNow(new Date(message.createdAt), { addSuffix: true })
    : '';

  const mediaType = normalizedMessage.mediaType;
  const originalUrl = mediaType === 'image'
    ? normalizedMessage.imageUrl
    : mediaType === 'video' ? normalizedMessage.videoUrl : undefined;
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

  const [sessionId] = useState(() => {
    const id = uuidv4();
    sessionStorage.setItem(
      `reaction-session-${message.id}`,
      JSON.stringify({ id, createdAt: Date.now() })
    );
    return id;
  });

  // Reuse the same request if React replays the effect. After the countdown
  // the displayed attachment owns loading and error handling.
  const preloadRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  useEffect(() => {
    if (!mediaUrl || !passcodeVerified || countdownComplete || mediaError) {
      preloadRef.current = null;
      return;
    }

    const media = preloadRef.current ?? (mediaType === 'image' ? new Image() : document.createElement('video'));
    preloadRef.current = media;
    const timeout = window.setTimeout(() => setMediaError(true), 30000);
    const ready = () => {
      window.clearTimeout(timeout);
      setReadyMediaUrl(mediaUrl);
    };
    if (media instanceof HTMLVideoElement) {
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
  }, [mediaUrl, mediaType, passcodeVerified, countdownComplete, mediaError]);

  const handleMediaError = useCallback(() => setMediaError(true), []);
  const retryMedia = () => {
    if (!mediaError || mediaRetryCount >= MAX_RETRIES) return;
    setMediaRetryCount(mediaRetryCount + 1);
    setMediaError(false);
  };

  usePrompt({
    when: pendingReaction !== null,
    message: 'Your reaction upload is unconfirmed. Leave this page and lose the recording?',
  });

  useEffect(() => {
    if (!pendingReaction) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [pendingReaction]);

  const uploadReaction = useCallback(async (recording: PendingReaction) => {
    if (uploadInFlight.current) return;
    uploadInFlight.current = true;
    setIsUploading(true);
    try {
      const response = await reactionsApi.uploadVideoToReaction(recording.id, recording.blob);
      if (response.data?.success !== true) throw new Error('Reaction upload unconfirmed');
      setPendingReaction(null);
      setIsReactionRecorded(true);
      toast.success('Reaction uploaded successfully');
    } catch {
      // Keep the original recording and ID for a manual retry, including on network errors.
      setPendingReaction(recording);
    } finally {
      uploadInFlight.current = false;
      setIsUploading(false);
    }
  }, []);

  const handleReactionComplete = useCallback((blob: Blob) => {
    if (!reactionId) return; // The countdown is only armed after init returns an ID.
    const recording = { id: reactionId, blob };
    setPendingReaction(recording);
    setShowRecorder(false);
    void uploadReaction(recording);
  }, [reactionId, uploadReaction]);

  const handleSendReply = async () => {
    const text = replyText.trim();
    if (!text || !reactionId) return;
    setIsSendingReply(true);
    setReplyError(null);

    try {
      await repliesApi.sendText(reactionId, text);
      setReplyText('');
      toast.success('Reply sent successfully');
    } catch (error) {
      console.error('Reply error:', error);
      setReplyError('Failed to send reply. Please try again.');
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleVideoReplyComplete = async (blob: Blob) => {
    if (!reactionId) return;
    setIsUploadingReply(true);
    try {
      await repliesApi.sendMedia(reactionId, blob);
      toast.success('Reply uploaded');
      setShowVideoReply(false);
    } catch (error) {
      console.error('Video reply error:', error);
      toast.error('Failed to upload reply');
    } finally {
      setIsUploadingReply(false);
    }
  };


  const handlePasscodeSubmit = async (passcode: string) => {
    const valid = await onSubmitPasscode(passcode);
    if (valid) setPasscodeVerified(true);
    return valid;
  };

  const handleStartReaction = async () => {
    if (isStarting || isNameSubmitted || mediaUnavailable) return;
    if (!recipientName.trim()) {
      setPermissionError('Please enter your name to start the reaction.');
      return;
    }
    if (
      (normalizedMessage.mediaType === 'image' || normalizedMessage.mediaType === 'video') &&
      normalizedMessage.moderationStatus === 'rejected'
    ) {
      toast.error(MESSAGE_ERRORS.CONTENT_UNAVAILABLE);
      setPermissionError(MESSAGE_ERRORS.CONTENT_UNAVAILABLE);
      setIsNameSubmitted(false);
      setTriggerCountdown(false);
      return;
    }
    setIsStarting(true);
    try {
      const currentSessionId = String(sessionId); // Ensure it's a string
      const res = await reactionsApi.init(
        message.id,
        currentSessionId,
        recipientName || undefined,
        linkId
      );
      if (res.data.reactionId) {
        setReactionId(res.data.reactionId);
        onInitReactionId?.(res.data.reactionId);
        setIsNameSubmitted(true);
        setPermissionError(null);
        setTriggerCountdown(true);
      } else {
        throw new Error('Reaction ID not received.');
      }
    } catch (err) {
      console.error('❌ Failed to initialize reaction:', err);
      if (err instanceof AxiosError && err.response) {
        const backendError = err.response?.data?.error;
        // Check for the specific reaction limit error
        if (
          backendError &&
          typeof backendError === 'string' &&
          (backendError.includes(
            'This user can no longer receive reaction at this time (limit reached)'
          ) ||
            backendError.includes('Reaction limit reached for this message.'))
        ) {
          setPermissionError(REACTION_ERRORS.REACTION_LIMIT_CONTACT_SENDER);
          setIsNameSubmitted(false);
          setTriggerCountdown(false);
        } else {
          // Default handling for other Axios errors (or if the error string changes again)
          const backendErrorMessage = backendError || 'Failed to initialize reaction session.';
          setPermissionError(backendErrorMessage);
          setIsNameSubmitted(false);
          setTriggerCountdown(false);
        }
      } else {
        // Handle non-Axios errors or Axios errors without a response
        let genericMessage = 'Unable to start a reaction session. Please refresh and try again.';
        if (err instanceof Error && err.message) {
          if (!String(err.message).toLowerCase().includes('status code')) {
            genericMessage = err.message;
          }
        }
        setPermissionError(genericMessage);
        toast.error(genericMessage);
        // Reset UI state
        setIsNameSubmitted(false);
        setTriggerCountdown(false);
      }
    } finally {
      setIsStarting(false);
    }
  };

  const handleCountdownComplete = () => {
    setCountdownComplete(true);
  };

  const renderErrorCard = (title: string, messageText?: string, showRefresh?: boolean) => (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-neutral-50 px-4 py-2 dark:bg-neutral-900 sm:py-6">
      <div className="card mx-auto max-w-md p-6 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-yellow-100 dark:bg-yellow-900">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-6 w-6 text-yellow-600 dark:text-yellow-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </div>
        <h3 className="text-lg font-medium text-neutral-900 dark:text-white text-center">
          {title}
        </h3>
        {messageText && (
          <div className="mt-4 rounded-md bg-blue-50 p-4 text-center dark:bg-blue-900/30">
            <p className="text-sm font-medium text-blue-700 dark:text-blue-300 text-center">
              {messageText}
            </p>
          </div>
        )}
        {showRefresh && (
          <div className="mt-6 flex justify-center">
            <button
              onClick={() => window.location.reload()}
              className="btn btn-primary bg-yellow-600 hover:bg-yellow-700 dark:bg-yellow-700 dark:hover:bg-yellow-600"
            >
              Refresh Page
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (message.onetime && message.linkViewed) {
    return renderErrorCard('Link Expired', MESSAGE_ERRORS.LINK_EXPIRED, true);
  }

  if (!passcodeVerified && message.hasPasscode) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-neutral-50 px-4 py-2 dark:bg-neutral-900">
        <PasscodeEntry onSubmitPasscode={handlePasscodeSubmit} />
      </div>
    );
  }

  if (permissionError) {
    if (permissionError === REACTION_ERRORS.REACTION_LIMIT_CONTACT_SENDER) {
      return renderErrorCard(
        'Reaction Limit Reached',
        REACTION_ERRORS.REACTION_LIMIT_CONTACT_SENDER,
        true
      );
    }
    if (permissionError === MESSAGE_ERRORS.CONTENT_UNAVAILABLE) {
      return renderErrorCard(MESSAGE_ERRORS.CONTENT_UNAVAILABLE);
    }
    if (
      permissionError === MESSAGE_ERRORS.LINK_EXPIRED ||
      permissionError === MESSAGE_ERRORS.ALREADY_VIEWED ||
      permissionError.toLowerCase().includes('link expired')
    ) {
      return renderErrorCard('Link Expired', MESSAGE_ERRORS.LINK_EXPIRED, true);
    }

    return (
      <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-neutral-50 px-4 py-2 dark:bg-neutral-900 sm:py-6">
        <PermissionRequest permissionType="both" errorMessage={permissionError} />
      </div>
    );
  }

  const renderMediaError = () => (
    <div role="alert" className="mx-auto mt-4 max-w-md rounded bg-yellow-100 p-4 text-center text-yellow-900">
      {mediaRetryCount < MAX_RETRIES ? (
        <>
          <p>Couldn’t load the {mediaType}.</p>
          <button type="button" onClick={retryMedia} className="btn btn-secondary mt-2">
            Retry
          </button>
        </>
      ) : (
        <p>Couldn’t load the {mediaType} after {MAX_RETRIES} retries.</p>
      )}
    </div>
  );

  const renderMessageContent = () => (
    <div className="card w-full max-w-2xl mx-auto animate-slide-up">
      {message.sender && (
        <div className="mb-4 flex items-center">
          <div className="h-10 w-10 rounded-full bg-neutral-200 dark:bg-neutral-700 overflow-hidden">
            {message.sender.picture ? (
              <img
                src={message.sender.picture}
                alt={message.sender.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex items-center justify-center h-full w-full bg-primary-600 text-white">
                {message.sender.name.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <div className="ml-3">
            <p className="font-medium text-neutral-900 dark:text-white">{message.sender.name}</p>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">{formattedDate}</p>
          </div>
        </div>
      )}

      <div className="prose prose-neutral dark:prose-invert">
        <p className="whitespace-pre-wrap text-neutral-800 dark:text-neutral-200">
          {message.content}
        </p>
      </div>

      {mediaError ? renderMediaError() : mediaUrl && (
        <div className="mt-4 overflow-hidden rounded-lg">
          {mediaType === 'image' ? (
            <img
              key={mediaUrl}
              src={mediaUrl}
              alt="Message attachment"
              className="w-full object-cover"
              onError={handleMediaError}
            />
          ) : (
            <VideoPlayer
              key={mediaUrl}
              src={mediaUrl}
              poster={normalizedMessage.thumbnailUrl || undefined}
              className="w-full object-cover"
              autoPlay={countdownComplete}
              onError={handleMediaError}
            />
          )}
        </div>
      )}

      <div className="mt-6">
        <h3 className="mb-2 text-xl font-semibold text-neutral-900 dark:text-white">
          Reply to {message.sender?.name || 'the sender'}
        </h3>
        <p className="mb-4 text-neutral-600 dark:text-neutral-300">
          Share your thoughts or say thanks—your reply means a lot!
        </p>
          {isReactionRecorded && (
            <div className="mb-4 flex gap-2">
              <button onClick={() => setShowVideoReply(true)} className="btn btn-secondary">
                Record Video Reply
              </button>
            </div>
          )}
        {showVideoReply && (
          <div className="mb-4">
            <WebcamRecorder
              isReplyMode
              onRecordingComplete={handleVideoReplyComplete}
              maxDuration={30000}
              autoStart
              hidePreviewAfterCountdown={false}
            />
          </div>
        )}
        <div className="flex items-center space-x-3">
          <textarea
            value={replyText}
            onChange={e => setReplyText(e.target.value)}
            placeholder={`Let ${message.sender?.name || 'them'} know what you think!`}
            className="flex-1 p-3 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
            rows={3}
            maxLength={500}
            disabled={isSendingReply}
          />
          <button
            onClick={handleSendReply}
            disabled={!replyText.trim() || isSendingReply || !reactionId}
            className={`btn btn-primary ${!replyText.trim() || isSendingReply || !reactionId ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {isSendingReply ? 'Sending...' : 'Send Reply'}
          </button>
        </div>
        {replyError && <p className="text-sm text-red-600 mt-2">{replyError}</p>}
        <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
          {replyText.length}/500 characters
        </p>
        {isUploadingReply && <p className="mt-2 text-sm text-neutral-500">Uploading reply...</p>}
      </div>
      {isReactionRecorded && (
        <div className="mt-8 text-center">
          <p className="text-sm text-neutral-700 dark:text-neutral-300">
            Get reactions to your own messages by{' '}
            <Link
              to="/"
              className="font-semibold text-primary-600 hover:text-primary-700 dark:hover:text-primary-500 underline"
            >
              signing up here
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      <RecordingBorder isVisible={isWebcamRecording} />
      <div
        className={
          'relative flex min-h-[100dvh] w-full flex-col items-center justify-center bg-neutral-50 px-4 py-2 dark:bg-neutral-900 sm:py-6'
        }
      >
        {showRecorder && !isNameSubmitted && (
          <div className="absolute right-4 top-4">
            <DarkModeToggle />
          </div>
        )}
        {showRecorder && !isReactionRecorded && (
          <div className="w-full max-w-md mx-auto mb-4">
            <WebcamRecorder
              onRecordingComplete={handleReactionComplete}
              maxDuration={
                normalizedMessage.reaction_length ? normalizedMessage.reaction_length * 1000 : 15000
              }
              countdownDuration={5}
              onPermissionDenied={err => setPermissionError(err)}
              autoStart={false}
              triggerCountdownSignal={triggerCountdown}
              onCountdownComplete={handleCountdownComplete}
              hidePreviewAfterCountdown={true}
              onStatusUpdate={setWebcamStatusMessage}
              onWebcamError={setWebcamInlineError}
              isUploading={isUploading}
              hideUploadSpinner={isUploading}
              onRecordingStatusChange={setIsWebcamRecording}
            />
          </div>
        )}
        {showRecorder && !isNameSubmitted && (
          <div className="mb-4 w-full max-w-md mx-auto">
            <label
              htmlFor="recipientName"
              className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1 text-center"
            >
              Say hello with your name
            </label>
            <input
              type="text"
              id="recipientName"
              value={recipientName}
              onChange={e => setRecipientName(e.target.value)}
              placeholder="Enter your name"
              className="w-full p-2 border border-neutral-300 rounded-md dark:bg-neutral-700 dark:border-neutral-600 dark:text-white"
              disabled={isStarting || isNameSubmitted}
            />
            {message.onetime && (
              <div className="mt-2 rounded-md bg-red-100 p-2 text-center text-red-700 dark:bg-red-900/40 dark:text-red-300">
                This link can only be viewed once.
              </div>
            )}
            <button
              onClick={handleStartReaction}
              disabled={!recipientName.trim() || isStarting || isNameSubmitted || mediaUnavailable}
              className="btn btn-primary w-full mt-2"
            >
              Start Reaction
            </button>
            {waitingForMedia && <p role="status" className="mt-2 text-center">Loading the {mediaType}…</p>}
            {hasAttachment && !mediaUrl && <p role="alert" className="mt-2 text-center">The {mediaType} is unavailable.</p>}
            <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400 text-center">
              By continuing, you are accepting the{' '}
              <Link to="/terms" className="underline hover:text-primary-600">
                Terms and Conditions
              </Link>
              ,{' '}
              <Link to="/privacy" className="underline hover:text-primary-600">
                Privacy Policy
              </Link>
              , and{' '}
              <Link to="/cookie-policy" className="underline hover:text-primary-600">
                Cookie Policy
              </Link>
              .
            </p>
            {!permissionError && webcamStatusMessage && (
              <p className="text-sm text-gray-500 mt-2 text-center">{webcamStatusMessage}</p>
            )}
            {!permissionError && webcamInlineError && (
              <p className="text-sm text-red-600 mt-2 text-center">{webcamInlineError}</p>
            )}
          </div>
        )}
        {pendingReaction && !isUploading && (
          <div role="alert" className="mb-4 w-full max-w-md rounded bg-yellow-100 p-4 text-center text-yellow-900">
            <p>We couldn’t confirm your upload. Keep this tab open to retry your recording.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button type="button" className="btn btn-primary" onClick={() => uploadReaction(pendingReaction)}>
                Retry upload
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setPendingReaction(null)}>
                Discard recording
              </button>
            </div>
          </div>
        )}
        {!countdownComplete && mediaError && renderMediaError()}
        {countdownComplete && renderMessageContent()}
      </div>
      {isUploading && (
        <div className="fixed inset-0 bg-black/70 flex flex-col items-center justify-center z-50">
          <div className="h-16 w-16 animate-spin rounded-full border-8 border-neutral-300 border-t-primary-600 mb-4"></div>
          <p className="text-white text-xl font-semibold">Uploading Reaction...</p>
          <p className="text-neutral-200 text-md">Please wait a moment.</p>
        </div>
      )}
      {isUploadingReply && (
        <div className="fixed inset-0 bg-black/70 flex flex-col items-center justify-center z-50">
          <div className="h-16 w-16 animate-spin rounded-full border-8 border-neutral-300 border-t-primary-600 mb-4"></div>
          <p className="text-white text-xl font-semibold">Uploading Reply...</p>
          <p className="text-neutral-200 text-md">Please wait a moment.</p>
        </div>
      )}
    </>
  );
};

export default MessageViewer;
