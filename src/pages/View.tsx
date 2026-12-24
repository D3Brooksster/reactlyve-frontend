import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import Brand from '../components/common/Brand';
import DarkModeToggle from '../components/common/DarkModeToggle';
import LoadingSpinner from '../components/common/LoadingSpinner';
import PasscodeEntry from '../components/recipient/PasscodeEntry';
import MessageViewer from '../components/recipient/MessageViewer';
import RecipientError from '../components/recipient/RecipientError';
import api from '../services/api';
import { normalizeMessage } from '../utils/normalizeKeys';
import type { Message } from '../types/message';

type LinkState =
  | { status: 'loading' | 'expired' | 'missing' | 'failed' | 'locked' }
  | { status: 'ready'; message: Message; passcode?: string };

async function loadLink(
  id: string,
  verified?: { passcode: string; message?: Message }
): Promise<LinkState> {
  try {
    const link = verified?.message ?? (await api.get(`/messages/view/${id}`)).data;
    if (!link) return { status: 'missing' };
    if (link.onetime && link.linkViewed) return { status: 'expired' };

    // Avoid fetching a protected attachment while the passcode prompt is still open.
    const unlocked = !!verified || link.passcodeVerified === true;
    if (link.hasPasscode && !unlocked) return { status: 'locked' };
    // Legacy link responses contained metadata only. A null mediaType is a complete text message.
    const data = link.content !== undefined && link.mediaType !== undefined
      ? link
      : (await api.get(`/messages/${link.id}`)).data;
    const message = normalizeMessage(data);
    if (!message) return { status: 'missing' };
    if (message.hasPasscode && !message.passcodeVerified && !unlocked) return { status: 'locked' };
    message.onetime = link.onetime ?? message.onetime;
    message.linkViewed = link.linkViewed ?? message.linkViewed;
    if (message.onetime && message.linkViewed) return { status: 'expired' };
    return { status: 'ready', message, passcode: verified?.passcode };
  } catch (error) {
    if (isAxiosError(error)) {
      if (error.response?.status === 404) return { status: 'missing' };
      if (error.response?.status === 410) return { status: 'expired' };
    }
    return { status: 'failed' };
  }
}

const RecipientMessage = ({ id }: { id: string }) => {
  const [state, setState] = useState<LinkState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    void loadLink(id).then(result => {
      if (active) setState(result);
    });
    return () => {
      active = false;
    };
  }, [id]);

  const handleSubmitPasscode = async (passcode: string) => {
    try {
      const verification = await api.post(`/messages/${id}/verify-passcode`, { passcode });
      if (
        verification.data?.verified === false ||
        (!verification.data?.verified && verification.status !== 200)
      )
        return false;
      const result = await loadLink(id, { passcode, message: verification.data?.message });
      setState(result);
      return result.status === 'ready';
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 410) {
        setState({ status: 'expired' });
        return false;
      }
      if (isAxiosError(error) && [400, 401, 403, 422].includes(error.response?.status ?? 0))
        return false;
      // Connectivity issues should not be counted as incorrect guesses.
      throw error;
    }
  };

  switch (state.status) {
    case 'loading':
      return (
        <div
          role="status"
          className="flex flex-col items-center gap-3 text-sm text-neutral-600 dark:text-neutral-300"
        >
          <LoadingSpinner size="lg" />
          Loading message…
        </div>
      );
    case 'locked':
      return <PasscodeEntry onSubmitPasscode={handleSubmitPasscode} />;
    case 'expired':
      return (
        <RecipientError
          title="This link has expired"
          description="Ask the sender for a new link to open this message."
        />
      );
    case 'missing':
      return (
        <RecipientError
          title="Message not found"
          description="Check that you opened the whole link, or ask the sender to share it again."
        />
      );
    case 'failed':
      return (
        <RecipientError
          title="We couldn’t load the message"
          description="Check your connection and try again."
          retry
        />
      );
    case 'ready':
      return <MessageViewer message={state.message} linkId={id} passcode={state.passcode} />;
  }
};

const View = () => {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="flex min-h-dvh flex-col bg-neutral-50 dark:bg-neutral-900">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
        <Brand />
        <DarkModeToggle />
      </header>
      <main className="flex w-full flex-1 flex-col items-center justify-center px-4 pt-2 pb-10 sm:pb-16">
        {id ? (
          <RecipientMessage key={id} id={id} />
        ) : (
          <RecipientError
            title="Invalid link"
            description="Ask the sender to share the message link again."
          />
        )}
      </main>
    </div>
  );
};

export default View;
