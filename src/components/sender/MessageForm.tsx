import { useEffect, useRef, useState } from 'react';
import { ArrowRight, PenLine, SlidersHorizontal } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AxiosError } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { useAuth } from '../../context/AuthContext';
import { messagesApi, messageLinksApi } from '../../services/api';
import { classNames } from '../../utils/classNames';
import { VALIDATION_ERRORS, MESSAGE_ERRORS } from '../constants/errorMessages';
import Button from '../common/Button';
import { showToast } from '../common/ErrorToast';
import MediaUploader from './MediaUploader';
import PasscodeCreator from './PasscodeCreator';
import LinkGenerator, { type OneTimeLink } from './LinkGenerator';
import ContactPreferences from '../common/ContactPreferences';

const MIN_PASSCODE_LENGTH = 4;
const MAX_MESSAGE_LENGTH = 500;
const MAX_CONCURRENT_LINK_CREATIONS = 4;

// Use Zod's interpreter so validation never probes for dynamic code execution.
z.config({ jitless: true });

const messageSchema = z
  .object({
    message: z
      .string()
      .max(MAX_MESSAGE_LENGTH, VALIDATION_ERRORS.MESSAGE_TOO_LONG)
      .refine(value => value.trim().length > 0, VALIDATION_ERRORS.REQUIRED_FIELD),
    hasPasscode: z.boolean(),
    passcode: z.string(),
    reaction_length: z
      .number()
      .min(10, VALIDATION_ERRORS.REACTION_LENGTH_MIN)
      .max(30, VALIDATION_ERRORS.REACTION_LENGTH_MAX),
    linkType: z.enum(['reusable', 'one-time']),
    oneTimeLinkCount: z.number().int().min(1).max(20),
  })
  .refine(
    ({ hasPasscode, passcode }) => !hasPasscode || passcode.trim().length >= MIN_PASSCODE_LENGTH,
    { path: ['passcode'], message: VALIDATION_ERRORS.PASSCODE_TOO_SHORT }
  );

type MessageFormValues = z.infer<typeof messageSchema>;

interface MessageFormProps {
  initialMessage?: string;
  className?: string;
}

interface CreatedMessage {
  id: string;
  shareableLink: string;
  requested: number;
  created: number;
  pendingKeys: string[];
  links: OneTimeLink[];
  listUnavailable: boolean;
}

// The primary URL can be relative when the API serves the frontend on the same origin.
function primaryLink(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return;
  try {
    const url = new URL(value, window.location.origin);
    if (!['http:', 'https:'].includes(url.protocol)) return;
    const id = url.pathname.match(/\/(?:m|view)\/([^/]+)\/?$/)?.[1];
    return id ? { id, url: url.href } : undefined;
  } catch {
    return;
  }
}

async function refreshLinks(result: CreatedMessage): Promise<CreatedMessage> {
  try {
    const { data } = await messageLinksApi.list(result.id);
    if (data?.success === false || !Array.isArray(data?.links)) {
      return { ...result, listUnavailable: true };
    }
    // Duplicate rows refer to the same URL. If an ID is missing, refresh before retrying.
    const knownURLs = new Map(result.links.map(link => [link.id, link.url]));
    const byId = new Map<string, OneTimeLink>();
    for (const link of data.links) {
      if (link.onetime !== true) continue;
      if (typeof link.id !== 'string' || !link.id.trim()) {
        return { ...result, listUnavailable: true };
      }
      byId.set(link.id, {
        id: link.id,
        url:
          knownURLs.get(link.id) ?? `${window.location.origin}/view/${encodeURIComponent(link.id)}`,
        viewed: link.linkViewed ?? link.viewed,
      });
    }
    // A stale list should not make a URL disappear or trigger new writes.
    if (result.links.some(link => !byId.has(link.id))) {
      return { ...result, listUnavailable: true };
    }
    const links = Array.from(byId.values());
    // A timed-out POST may have succeeded. Count confirmed links before retrying.
    const created = Math.max(result.created, links.length);
    return { ...result, links, created, listUnavailable: links.length < created };
  } catch {
    return { ...result, listUnavailable: true };
  }
}

async function createMissingLinks(result: CreatedMessage): Promise<CreatedMessage> {
  if (!result.id || !result.pendingKeys.length) return result;
  const pendingKeys: string[] = [];
  // Each worker claims one key at a time. Reconcile only after all writes have settled.
  const queue = result.pendingKeys.values();
  async function createLinks() {
    for (const key of queue) {
      try {
        const response = await messageLinksApi.create(result.id, true, key);
        if (response.data?.success === false) pendingKeys.push(key);
      } catch {
        // The original write may still commit. Always replay its key, even after a fresh list.
        pendingKeys.push(key);
      }
    }
  }
  const workers = Math.min(MAX_CONCURRENT_LINK_CREATIONS, result.pendingKeys.length);
  await Promise.all(Array.from({ length: workers }, createLinks));
  const created = Math.max(result.created, result.requested - pendingKeys.length);
  return refreshLinks({ ...result, pendingKeys, created });
}

const MessageForm = ({ className, initialMessage = '' }: MessageFormProps) => {
  const { user, refreshProfile } = useAuth();
  useEffect(() => {
    void refreshProfile?.({ ifStale: true });
  }, [refreshProfile]);
  const credits = user?.specialOccasionCredits ?? 0;
  const [spendCredit, setSpendCredit] = useState(false);
  const useCredit = spendCredit && credits > 0;
  const creditRequest = useRef<{ key: string; values: string; file?: File }>();
  const [uncertain, setUncertain] = useState(false);
  const sending = useRef(false);
  const isMessageLimitReached = !!(
    user &&
    user.maxMessagesPerMonth != null &&
    user.maxMessagesPerMonth >= 0 &&
    (user.currentMessagesThisMonth ?? 0) >= user.maxMessagesPerMonth
  );

  const [media, setMedia] = useState<{ file: File; type: 'image' | 'video' } | null>(null);
  const [isPreparingMedia, setIsPreparingMedia] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdMessage, setCreatedMessage] = useState<CreatedMessage | null>(null);
  const reactionCap = user?.maxReactionsPerMonth;
  const noReactions =
    user?.maxReactionsPerMessage === 0 ||
    (reactionCap != null &&
      reactionCap >= 0 &&
      (user?.reactionsReceivedThisMonth ?? 0) >= reactionCap);
  const allowanceExhausted = (isMessageLimitReached || noReactions) && !useCredit;
  const disabled = allowanceExhausted || isSubmitting;
  const perMessage = user?.maxReactionsPerMessage;
  const normalLimit = perMessage != null && perMessage > 0 ? Math.min(20, perMessage) : 20;
  const linkLimit = useCredit ? 10 : normalLimit;
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isValid },
  } = useForm<MessageFormValues>({
    resolver: zodResolver(messageSchema),
    mode: 'onChange',
    defaultValues: {
      message: initialMessage,
      hasPasscode: false,
      passcode: '',
      reaction_length: 15,
      linkType: 'reusable',
      oneTimeLinkCount: 1,
    },
  });

  const { message, hasPasscode, passcode, reaction_length, linkType, oneTimeLinkCount } = watch();

  const onSubmit = async (data: MessageFormValues) => {
    if (disabled || isPreparingMedia || sending.current) return;
    if (data.linkType === 'one-time' && data.oneTimeLinkCount > linkLimit) return;
    sending.current = true;
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      if (useCredit) {
        // Reuse the same request ID after an interrupted response, never for another draft.
        const values = JSON.stringify(data);
        if (
          creditRequest.current &&
          (creditRequest.current.values !== values || creditRequest.current.file !== media?.file)
        ) {
          setUncertain(true);
          return;
        }
        creditRequest.current ??= { key: uuidv4(), values, file: media?.file };
        formData.append('useSpecialOccasion', 'true');
        formData.append('specialOccasionRequestId', creditRequest.current.key);
      }
      formData.append('content', data.message);
      formData.append('hasPasscode', data.hasPasscode.toString());
      if (media) {
        formData.append('media', media.file);
        formData.append('mediaType', media.type);
        formData.append('mediaSize', media.file.size.toString());
      }
      if (data.hasPasscode) {
        formData.append('passcode', data.passcode);
      }
      formData.append('reaction_length', data.reaction_length.toString());
      const oneTimeOnly = data.linkType === 'one-time';
      formData.append('onetime', String(oneTimeOnly));
      if (oneTimeOnly) formData.append('singleUseOnly', 'true');

      const response = await messagesApi.createWithFormData(formData);
      if (response.data?.success === false) {
        showToast({ message: MESSAGE_ERRORS.CREATE_FAILED, type: 'error' });
        return;
      }
      void refreshProfile?.();
      if (useCredit && response.data?.specialOccasion !== true) {
        setUncertain(true);
        return;
      }
      const { id, shareableLink, onetime, singleUseOnly } = response.data;
      const primary = primaryLink(shareableLink);
      const matchesSelection = oneTimeOnly
        ? onetime === true && singleUseOnly === true
        : onetime !== true && singleUseOnly !== true;
      // The message and its first link are created together. Never present an unconfirmed
      // URL or retry message creation after a successful write.
      const first = matchesSelection ? primary : undefined;
      const requested = oneTimeOnly ? data.oneTimeLinkCount : 0;
      const message: CreatedMessage = {
        id: id || '',
        shareableLink: !oneTimeOnly && first ? first.url : '',
        requested,
        created: oneTimeOnly && first ? 1 : 0,
        pendingKeys: Array.from({ length: first ? Math.max(0, requested - 1) : 0 }, () => uuidv4()),
        links: oneTimeOnly && first ? [first] : [],
        listUnavailable: false,
      };
      setCreatedMessage(message);
      if (!first || !message.pendingKeys.length) return;
      const result = await createMissingLinks(message);
      setCreatedMessage(result);

      if (result.created !== result.requested || result.listUnavailable) {
        showToast({
          message: `Message created. ${result.created} one-time links confirmed. You requested ${result.requested}.`,
          type: 'warning',
        });
      }
    } catch (error) {
      if (useCredit) {
        if (error instanceof AxiosError && [400, 403].includes(error.response?.status ?? 0)) {
          creditRequest.current = undefined;
          setUncertain(false);
          void refreshProfile?.();
          showToast({
            message: error.response?.data?.error || 'Check your Special Occasion balance.',
            type: 'error',
          });
        } else {
          setUncertain(true);
        }
      } else if (error instanceof AxiosError && error.response) {
        // Other HTTP errors are shown by the shared interceptor.
        const detail = error.response.data?.error || error.response.data?.message || '';
        if ([429, 403].includes(error.response.status) && /limit reached/i.test(detail)) {
          void refreshProfile?.();
        }
      } else {
        showToast({ message: MESSAGE_ERRORS.CREATE_FAILED, type: 'error' });
      }
    } finally {
      sending.current = false;
      setIsSubmitting(false);
    }
  };

  const retryLinks = async () => {
    if (!createdMessage?.id || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const latest = await refreshLinks(createdMessage);
      // Never issue more POSTs when we cannot establish how many links already exist.
      if (
        latest.listUnavailable ||
        latest.created >= latest.requested ||
        createdMessage.listUnavailable
      ) {
        setCreatedMessage(latest);
      } else {
        setCreatedMessage(await createMissingLinks(latest));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdMessage) {
    return (
      <LinkGenerator
        shareableLink={createdMessage.shareableLink}
        hasPasscode={hasPasscode}
        passcode={passcode}
        links={createdMessage.links}
        requested={createdMessage.requested}
        created={createdMessage.created}
        listUnavailable={createdMessage.listUnavailable}
        onRetry={createdMessage.id && createdMessage.created ? retryLinks : undefined}
        isRetrying={isSubmitting}
        className={className}
      >
        {user && (user.role !== 'guest' || user.googleId) && (
          <ContactPreferences key={user.id} afterCreation />
        )}
      </LinkGenerator>
    );
  }

  return (
    <div className={className}>
      <h1 className="text-3xl font-bold tracking-tight text-neutral-900 sm:text-4xl dark:text-white">
        Create a message
      </h1>
      <p className="mt-2 text-neutral-600 dark:text-neutral-300">
        Write your surprise, then choose how to share it.
      </p>
      {credits > 0 && (
        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-primary-200 bg-primary-50 p-4 text-primary-950 dark:border-primary-800 dark:bg-primary-950 dark:text-primary-100">
          <input
            type="checkbox"
            checked={useCredit}
            disabled={isSubmitting}
            onChange={event => {
              const checked = event.target.checked;
              setSpendCredit(checked);
              const max = checked ? 10 : normalLimit;
              if (oneTimeLinkCount > max)
                setValue('oneTimeLinkCount', max, { shouldValidate: true });
            }}
            className="mt-1 rounded text-primary-600"
          />
          <span>
            <strong>Use a Special Occasion credit</strong> · {credits} available
            <span className="mt-1 block text-sm">
              Create one extra message with up to 10 reactions. This uses one credit and leaves your
              regular allowance untouched.
            </span>
          </span>
        </label>
      )}
      {uncertain && (
        <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          We couldn’t confirm delivery. Retry the unchanged message or check{' '}
          <a className="font-bold underline" href="/dashboard">
            your dashboard
          </a>{' '}
          before starting another one.
        </p>
      )}
      {allowanceExhausted && (
        <div
          className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200"
          role="alert"
        >
          {isMessageLimitReached
            ? 'Your plan’s message limit has been reached.'
            : 'Your plan has no reactions available for a new message.'}{' '}
          {credits > 0 ? (
            'Choose a Special Occasion credit above to send an extra message.'
          ) : (
            <a className="font-semibold underline" href="/profile">
              Review your allowance
            </a>
          )}
        </div>
      )}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-7 grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-6"
        encType="multipart/form-data"
      >
        <section className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-7 dark:border-neutral-700 dark:bg-neutral-850">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
              <PenLine
                aria-hidden="true"
                className="size-5 text-primary-600 dark:text-primary-400"
              />
              <label htmlFor="message">Your Surprise Message</label>
            </h2>
            <span
              id="message-count"
              className="text-sm text-neutral-500 tabular-nums dark:text-neutral-400"
            >
              {message.length} / {MAX_MESSAGE_LENGTH}
            </span>
          </div>
          <textarea
            {...register('message')}
            required
            id="message"
            maxLength={MAX_MESSAGE_LENGTH}
            aria-invalid={!!errors.message}
            aria-describedby={errors.message ? 'message-count message-error' : 'message-count'}
            rows={6}
            placeholder="I’ve been waiting to tell you…"
            className={classNames(
              'block w-full rounded-xl border px-4 py-3 leading-relaxed placeholder:text-neutral-500 focus:border-primary-500 focus:ring-primary-500 disabled:opacity-60 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-400',
              errors.message ? 'border-red-500' : 'border-neutral-300 dark:border-neutral-600'
            )}
            disabled={disabled}
          />
          {errors.message && (
            <p
              id="message-error"
              role="alert"
              className="mt-2 text-sm text-red-700 dark:text-red-400"
            >
              {errors.message.message}
            </p>
          )}
          <h3 className="mt-6 mb-3 text-sm font-semibold">
            Photo or video{' '}
            <span className="font-normal text-neutral-500 dark:text-neutral-400">(optional)</span>
          </h3>
          <MediaUploader
            onMediaSelect={(file, type) => setMedia(file && type ? { file, type } : null)}
            onProcessingChange={setIsPreparingMedia}
            disabled={disabled}
          />
        </section>

        <section className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-7 dark:border-neutral-700 dark:bg-neutral-850">
          <h2 className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
            <SlidersHorizontal
              aria-hidden="true"
              className="size-5 text-primary-600 dark:text-primary-400"
            />
            Message settings
          </h2>
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <label htmlFor="reaction_length" className="text-sm font-semibold">
                Reaction length
              </label>
              <span className="rounded-lg bg-primary-50 px-2.5 py-1 text-sm font-bold text-primary-700 tabular-nums dark:bg-primary-900/40 dark:text-primary-300">
                {reaction_length} seconds
              </span>
            </div>
            <input
              {...register('reaction_length', { valueAsNumber: true })}
              id="reaction_length"
              type="range"
              min="10"
              max="30"
              aria-valuetext={`${reaction_length} seconds`}
              className="mt-2 block h-8 w-full cursor-pointer accent-primary-600"
              disabled={disabled}
            />
            <div
              className="flex justify-between text-xs text-neutral-500 dark:text-neutral-400"
              aria-hidden="true"
            >
              <span>10 sec</span>
              <span>30 sec</span>
            </div>
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">
              Recipients agree to record video and audio before opening your message. The first take
              sends automatically. They can replay it, but can’t re-record or delete it.
            </p>
          </div>
          <div className="my-5 space-y-1 border-y border-neutral-200 py-4 dark:border-neutral-700">
            <PasscodeCreator
              onTogglePasscode={enabled => {
                if (!enabled) setValue('passcode', '');
                setValue('hasPasscode', enabled, { shouldValidate: true });
              }}
              onPasscodeChange={value => setValue('passcode', value, { shouldValidate: true })}
              enabled={hasPasscode}
              minLength={MIN_PASSCODE_LENGTH}
              disabled={disabled}
            />
            <fieldset className="mt-4" aria-describedby="link-description">
              <legend className="text-sm font-semibold">Link type</legend>
              <div className="mt-2 grid gap-2 min-[380px]:grid-cols-2">
                {(['reusable', 'one-time'] as const).map(type => (
                  <label
                    key={type}
                    className={classNames(
                      'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-2.5 text-sm font-semibold',
                      linkType === type
                        ? 'border-primary-500 bg-primary-50 text-primary-800 dark:bg-primary-900/30 dark:text-primary-200'
                        : 'border-neutral-300 dark:border-neutral-600'
                    )}
                  >
                    <input
                      {...register('linkType')}
                      type="radio"
                      value={type}
                      className="shrink-0 border-neutral-400 text-primary-600 focus:ring-primary-500 dark:border-neutral-500 dark:bg-neutral-900 dark:checked:bg-primary-600"
                      disabled={disabled}
                    />
                    {type === 'reusable' ? 'Reusable' : 'One-time only'}
                  </label>
                ))}
              </div>
              <p
                id="link-description"
                className="mt-2 text-sm text-neutral-600 dark:text-neutral-300"
              >
                {linkType === 'one-time'
                  ? 'Each link works for one reaction. Send a different link to each person.'
                  : 'Share the same link with several people. It can be opened again.'}
              </p>
            </fieldset>
            {linkType === 'one-time' && (
              <div className="pt-1.5">
                <label
                  htmlFor="oneTimeLinkCount"
                  className="flex items-center justify-between gap-2 text-sm font-semibold"
                >
                  Number of one-time links
                  <span className="tabular-nums">{oneTimeLinkCount}</span>
                </label>
                <input
                  {...register('oneTimeLinkCount', { valueAsNumber: true })}
                  id="oneTimeLinkCount"
                  type="range"
                  min="1"
                  max={linkLimit}
                  className="my-1 block h-8 w-full cursor-pointer accent-primary-600"
                  disabled={disabled}
                />
              </div>
            )}
          </div>
          <Button
            type="submit"
            fullWidth
            size="lg"
            isLoading={isSubmitting}
            disabled={
              disabled ||
              !isValid ||
              isPreparingMedia ||
              (linkType === 'one-time' && oneTimeLinkCount > linkLimit)
            }
            rightIcon={<ArrowRight size={18} aria-hidden="true" />}
          >
            {isPreparingMedia
              ? 'Preparing media…'
              : isSubmitting
                ? 'Creating message…'
                : useCredit
                  ? 'Create with 1 credit'
                  : 'Create Message'}
          </Button>
        </section>
      </form>
    </div>
  );
};

export default MessageForm;
