import { Navigate, Link, useSearchParams } from 'react-router-dom';
import GoogleAuthButton from '../components/auth/GoogleAuthButton';
import { useAuth } from '../context/AuthContext';
import MainLayout from '../layouts/MainLayout';
import { signInDestination } from '../utils/signInDestination';

export default function Login() {
  const { user, error } = useAuth();
  const [params] = useSearchParams();
  const destination = signInDestination(params.get('redirect'));
  if (user) return <Navigate to={destination} replace />;

  return (
    <MainLayout className="flex items-center justify-center px-4 py-14">
      <section className="card w-full max-w-md text-center sm:px-10 sm:py-10">
        <img className="mx-auto mb-5" width="52" height="52" alt="" src="/reactlyve.svg" />
        <h1 className="text-3xl font-extrabold">Sign in to Reactlyve</h1>
        <p className="mt-3 leading-relaxed text-neutral-600 dark:text-neutral-300">
          {destination.startsWith('/create')
            ? 'Sign in to create your surprise and get a link to share it.'
            : destination.startsWith('/pricing/request/')
              ? 'Sign in to review the Subscription Terms and request access by email.'
              : 'Create a message or catch up on the reactions people have sent you.'}
        </p>
        <GoogleAuthButton destination={destination} className="mt-7" />
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <p className="mt-6 border-t border-neutral-200 pt-5 text-sm leading-6 text-neutral-600 dark:border-neutral-700 dark:text-neutral-300">
          Read our{' '}
          <Link className="font-semibold underline underline-offset-2" to="/terms">
            Terms of Use
          </Link>
          ,{' '}
          <Link className="font-semibold underline underline-offset-2" to="/acceptable-use">
            Acceptable Use Policy
          </Link>{' '}
          and{' '}
          <Link className="font-semibold underline underline-offset-2" to="/privacy">
            Privacy Notice
          </Link>
          .
        </p>
      </section>
    </MainLayout>
  );
}
