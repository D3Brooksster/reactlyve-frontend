import { useRef, useState } from 'react';
import { Navigate, Link, useSearchParams } from 'react-router-dom';
import GoogleAuthButton from '../components/auth/GoogleAuthButton';
import { useAuth } from '../context/AuthContext';
import MainLayout from '../layouts/MainLayout';
import { rememberDestination, signInDestination } from '../utils/signInDestination';
import { AgreementForm } from './Signup';

export default function Login() {
  const { user, error, login, isLoading } = useAuth();
  const [params] = useSearchParams();
  const destination = signInDestination(params.get('redirect'));
  const [creating, setCreating] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  if (user) return <Navigate to={destination} replace />;

  function startGoogle(attempt?: string) {
    rememberDestination(destination);
    if (attempt) login(attempt);
    else login();
  }

  return (
    <MainLayout className="flex items-center justify-center px-4 py-10">
      <section className="card w-full max-w-lg text-center sm:px-10 sm:py-10">
        <img className="mx-auto mb-5" width="52" height="52" alt="" src="/reactlyve.svg" />
        <h1 tabIndex={-1} ref={title} className="text-3xl font-extrabold">
          {creating ? 'Create your Reactlyve account' : 'Sign in to Reactlyve'}
        </h1>
        <p className="mt-3 leading-relaxed text-neutral-600 dark:text-neutral-300">
          {creating
            ? 'Choose your Google account next. You’ll finish creating your account when you return.'
            : destination.startsWith('/create')
              ? 'Sign in to create your surprise and get a link to share it.'
              : destination.startsWith('/pricing/request/')
                ? 'Sign in to review the Subscription Terms and request access by email.'
                : 'Create a message or catch up on the reactions people have sent you.'}
        </p>
        <p className="my-5 text-sm leading-6 text-neutral-700 dark:text-neutral-200">
          You must be 18 or older to have an account. Read our{' '}
          <Link
            className="font-semibold underline underline-offset-2"
            to="/privacy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Privacy Notice
          </Link>{' '}
          to learn how we use your Google account details.
        </p>
        {creating ? (
          <div className="text-left">
            <AgreementForm onPrepared={startGoogle} signingIn={isLoading} />
          </div>
        ) : (
          <GoogleAuthButton isLoading={isLoading} onClick={() => startGoogle()} />
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <p className="mt-5 border-t border-neutral-200 pt-3 text-sm dark:border-neutral-700">
          {creating ? 'Already have an account?' : 'New to Reactlyve?'}{' '}
          <button
            type="button"
            className="min-h-11 font-bold text-primary-700 underline underline-offset-2 dark:text-primary-300"
            disabled={isLoading}
            onClick={() => {
              setCreating(!creating);
              title.current?.focus();
            }}
          >
            {creating ? 'Sign in' : 'Create account'}
          </button>
        </p>
      </section>
    </MainLayout>
  );
}
