import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';

/** Mirror the server's temporary limit without automatically retrying the request. */
export function useRetryAfter() {
  const [retryAt, setRetryAt] = useState(0);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => {
      // Background tabs can suspend timers. Always use the original deadline.
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  function handleRateLimit(error: unknown) {
    if (!isAxiosError(error) || error.response?.status !== 429) return false;
    // Cross-origin responses don't always expose the Retry-After header.
    const { data, headers } = error.response;
    const delay = Number(data?.retryAfterSeconds ?? headers?.['retry-after']);
    const seconds = Number.isFinite(delay) && delay > 0 ? Math.ceil(delay) : 10;
    setRetryAt(Date.now() + seconds * 1000);
    setRemaining(seconds);
    return true;
  }

  const retryLabel = remaining
    ? `Try again in ${remaining} ${remaining === 1 ? 'second' : 'seconds'}`
    : '';
  return { retryLabel, handleRateLimit };
}
