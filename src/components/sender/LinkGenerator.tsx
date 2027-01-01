import { type ReactNode, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Mail, QrCode, Share2 } from 'lucide-react';
import { classNames } from '../../utils/classNames';
import Button from '../common/Button';
import Modal from '../common/Modal';
import { showToast } from '../common/ErrorToast';
import { shareText } from './shareText';

export interface OneTimeLink {
  id: string;
  url: string;
  viewed?: boolean;
}

interface LinkGeneratorProps {
  shareableLink: string;
  hasPasscode: boolean;
  passcode?: string;
  links?: OneTimeLink[];
  requested?: number;
  created?: number;
  listUnavailable?: boolean;
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
  children?: ReactNode;
}

const shareTitle = 'A surprise for you';

const LinkGenerator = ({
  shareableLink,
  hasPasscode,
  passcode,
  links = [],
  requested = 0,
  created = 0,
  listUnavailable = false,
  onRetry,
  isRetrying = false,
  className,
  children,
}: LinkGeneratorProps) => {
  const [qr, setQr] = useState<{ url: string; title: string } | null>(null);
  const [copied, setCopied] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const incomplete = created < requested || listUnavailable;
  const extraLinks = created > requested;
  const needsAttention = !isRetrying && (incomplete || extraLinks);
  const canShare = typeof navigator.share === 'function';

  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(undefined), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async (value: string, kind: 'Link' | 'Passcode' = 'Link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      showToast({ message: `${kind} copied to clipboard`, type: 'success' });
    } catch {
      showToast({ message: 'Select the text and copy it manually.', type: 'error' });
    }
  };

  const share = async (url: string) => {
    try {
      await navigator.share({ title: shareTitle, text: shareText, url });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      showToast({ message: 'Couldn’t open sharing. Copy the link instead.', type: 'error' });
    }
  };

  const oneTimeOnly = requested > 0;
  const hasLink = oneTimeOnly ? created > 0 : !!shareableLink;
  const renderLink = (url: string, index?: number) => {
    const label = index === undefined ? 'Shareable Link' : `One-time link ${index + 1}`;
    const id = index === undefined ? 'shareable-link' : `one-time-link-${index}`;
    return (
      <>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-1">
          <label htmlFor={id} className="font-semibold">
            {label}
          </label>
          {!oneTimeOnly && (
            <span className="text-sm text-neutral-600 dark:text-neutral-300">Reusable</span>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            id={id}
            readOnly
            value={url}
            onFocus={event => event.currentTarget.select()}
            className="min-w-0 grow rounded-xl border-neutral-300 bg-neutral-50 text-sm text-neutral-900 dark:border-neutral-600 dark:bg-neutral-900 dark:text-white"
          />
          <Button
            type="button"
            aria-label={oneTimeOnly ? `Copy ${label}` : undefined}
            onClick={() => copy(url)}
            leftIcon={
              copied === url ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )
            }
          >
            {copied === url ? 'Copied' : 'Copy Link'}
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {canShare && (
            <Button
              variant="outline"
              className="grow"
              aria-label={oneTimeOnly ? `Share ${label}` : undefined}
              onClick={() => share(url)}
              leftIcon={<Share2 size={16} aria-hidden="true" />}
            >
              Share
            </Button>
          )}
          <Button
            as="a"
            aria-label={oneTimeOnly ? `Email ${label}` : undefined}
            href={`mailto:?subject=${encodeURIComponent(shareTitle)}&body=${encodeURIComponent(shareText + '\n\n' + url)}`}
            variant="outline"
            className="grow"
            leftIcon={<Mail size={16} aria-hidden="true" />}
          >
            Email
          </Button>
          <Button
            variant="outline"
            className="grow"
            aria-label={oneTimeOnly ? `Show QR code for ${label}` : undefined}
            onClick={() => setQr({ url, title: oneTimeOnly ? label : 'Reusable link' })}
            leftIcon={<QrCode size={16} aria-hidden="true" />}
          >
            QR code
          </Button>
        </div>
      </>
    );
  };

  return (
    <div className={classNames('mx-auto max-w-2xl', className)}>
      <div className="mb-6 text-center">
        <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
          <Check size={28} aria-hidden="true" />
        </span>
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-3xl font-bold tracking-tight text-neutral-900 outline-none sm:text-4xl dark:text-white"
        >
          {hasLink ? 'Your message is ready' : 'Message created'}
        </h1>
        <p
          role={hasLink ? undefined : 'alert'}
          className="mt-2 text-neutral-600 dark:text-neutral-300"
        >
          {!hasLink
            ? 'We couldn’t confirm your link settings. Check your dashboard before sharing.'
            : oneTimeOnly
              ? 'Each link works for one reaction. Send a separate link to each recipient.'
              : 'Share a link to reveal your surprise. Reactions will appear in your dashboard.'}
        </p>
      </div>
      <section className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white px-5 shadow-sm sm:px-7 dark:divide-neutral-700 dark:border-neutral-700 dark:bg-neutral-850">
        {!oneTimeOnly && shareableLink && <div className="py-6">{renderLink(shareableLink)}</div>}
        {hasLink && hasPasscode && passcode && (
          <div className="py-6">
            <label htmlFor="passcode" className="font-semibold">
              Passcode
            </label>
            <p className="mt-1 mb-3 text-sm text-neutral-600 dark:text-neutral-300">
              Send this separately. Your recipient will need it to open the message.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                id="passcode"
                readOnly
                value={passcode}
                onFocus={event => event.currentTarget.select()}
                className="min-w-0 grow rounded-xl border-neutral-300 bg-neutral-50 font-mono text-neutral-900 dark:border-neutral-600 dark:bg-neutral-900 dark:text-white"
              />
              <Button
                variant="outline"
                onClick={() => copy(passcode, 'Passcode')}
                leftIcon={<Copy size={16} aria-hidden="true" />}
              >
                {copied === passcode ? 'Copied' : 'Copy passcode'}
              </Button>
            </div>
          </div>
        )}

        {hasLink && oneTimeOnly && (
          <div className="py-6">
            <h2 className="font-semibold">One-time only</h2>
            {(requested > 1 || needsAttention) && (
              <div
                role={needsAttention ? 'alert' : 'status'}
                className={classNames(
                  'mt-2 text-sm',
                  needsAttention
                    ? 'rounded-xl bg-amber-50 p-3 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200'
                    : 'text-neutral-600 dark:text-neutral-300'
                )}
              >
                {!isRetrying &&
                  (extraLinks ? (
                    <p>
                      Found {created} one-time links. You requested {requested}. Review them in your
                      dashboard.
                    </p>
                  ) : (
                    <p>
                      {created} of {requested} one-time links created.
                    </p>
                  ))}
                {!isRetrying && listUnavailable && (
                  <p>We couldn’t load all your links. Refresh the list before retrying.</p>
                )}
                {incomplete &&
                  (onRetry ? (
                    <Button type="button" className="mt-2" onClick={onRetry} disabled={isRetrying}>
                      {isRetrying
                        ? 'Checking links…'
                        : listUnavailable
                          ? 'Refresh links'
                          : 'Retry missing links'}
                    </Button>
                  ) : (
                    <p>Check your dashboard to manage the missing links.</p>
                  ))}
              </div>
            )}
            {links.length > 0 && (
              <ul className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-700">
                {links.map((link, i) => (
                  <li key={link.id} className="py-5 first:pt-0 last:pb-0">
                    {link.viewed ? (
                      <p className="text-sm text-neutral-600 dark:text-neutral-300">
                        One-time link {i + 1} has already been used.
                      </p>
                    ) : (
                      renderLink(link.url, i)
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {hasLink && children}
      </section>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button as="a" href="/dashboard" variant="outline">
          Go to dashboard
        </Button>
        <Button as="a" href="/create" variant="ghost">
          Create another message
        </Button>
      </div>
      {qr && (
        <Modal isOpen onClose={() => setQr(null)} title={qr.title} size="sm">
          <div className="mx-auto w-fit rounded-xl bg-white p-5">
            <QRCodeSVG
              value={qr.url}
              size={240}
              className="h-auto max-w-full"
              title={`QR code for ${qr.title}`}
            />
          </div>
          <p className="mt-3 text-center text-sm text-neutral-600 dark:text-neutral-300">
            Scan this code to open the message.
          </p>
        </Modal>
      )}
    </div>
  );
};

export default LinkGenerator;
