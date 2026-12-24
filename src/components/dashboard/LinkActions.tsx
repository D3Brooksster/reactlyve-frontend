import { useState, type ReactNode } from 'react';
import { Copy, QrCode, Share2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { copyText } from './clipboard';
import { shareText } from '../sender/shareText';

interface LinkActionsProps {
  url: string;
  passcode?: string | null;
  children?: ReactNode;
}

const actionClass =
  'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-700';

export default function LinkActions({ url, passcode, children }: LinkActionsProps) {
  const [showQr, setShowQr] = useState(false);

  async function share() {
    try {
      await navigator.share({
        title: 'Reactlyve Message',
        text: shareText,
        url,
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      await copyText(url, 'Link');
    }
  }

  return (
    <div>
      <p className="select-all break-all rounded-lg bg-neutral-100 p-3 text-sm text-neutral-700 dark:bg-neutral-900 dark:text-neutral-200">
        {url}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <button
          onClick={() => copyText(url, 'Link')}
          className={`${actionClass} text-primary-700 dark:text-primary-300`}
        >
          <Copy size={16} aria-hidden /> Copy link
        </button>
        {typeof navigator.share === 'function' && (
          <button onClick={share} className={actionClass}>
            <Share2 size={16} aria-hidden /> Share
          </button>
        )}
        <button onClick={() => setShowQr(!showQr)} aria-expanded={showQr} className={actionClass}>
          <QrCode size={16} aria-hidden /> {showQr ? 'Hide QR' : 'QR code'}
        </button>
        {children}
      </div>
      {passcode && (
        <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
          The link doesn’t include the passcode. Send it separately.
        </p>
      )}
      {showQr && (
        <div className="mx-auto mt-3 w-fit max-w-full rounded-xl bg-white p-4">
          <QRCodeSVG
            value={url}
            size={192}
            className="h-auto max-w-full"
            title="Scan to open the message"
          />
        </div>
      )}
    </div>
  );
}
