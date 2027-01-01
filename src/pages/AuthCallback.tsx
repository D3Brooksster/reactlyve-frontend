import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { takeDestination } from '../utils/signInDestination';

export default function AuthCallback() {
  const navigate = useNavigate();
  const destination = useRef<string>();

  useEffect(() => {
    destination.current ??= takeDestination();
    navigate(destination.current, { replace: true, state: { afterSignIn: true } });
  }, [navigate]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5">
      <LoadingSpinner />
      <h1 className="text-xl font-bold">Finishing sign-in…</h1>
    </main>
  );
}
