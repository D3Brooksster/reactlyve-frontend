import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { signInDestination } from '../../utils/signInDestination';
import LoadingSpinner from '../common/LoadingSpinner';

const AccountAgreements = lazy(() => import('../../pages/Signup'));
const EmailInvitation = lazy(() => import('./EmailInvitation'));

function PolicyGate({ required }: { required: boolean }) {
  const { refreshProfile } = useAuth();
  const [opened, setOpened] = useState(!required);
  useEffect(() => {
    if (!required) setOpened(true);
  }, [required]);

  // Keep an open editor mounted if an API request discovered a newer policy.
  // A first visit must finish review before any protected content is requested.
  return (
    <>
      {required && <AccountAgreements onReviewed={refreshProfile} />}
      {(opened || !required) && (
        <div hidden={required}>
          <Outlet />
        </div>
      )}
    </>
  );
}

interface ProtectedRouteProps {
  requireAdmin?: boolean;
  isLoading?: boolean;
}

const ProtectedRoute = ({ requireAdmin = false }: ProtectedRouteProps) => {
  const { user, isLoading, isSigningOut } = useAuth();
  const location = useLocation();
  const navigation = useNavigationType();

  // Show loading spinner while checking authentication
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  // If not authenticated, redirect to login
  if (!user) {
    let destination = location.pathname;
    if (destination === '/create' && location.search.startsWith('?idea=')) {
      destination = signInDestination(destination + location.search);
    } else if (destination === '/admin' && location.hash === '#email-communications') {
      destination += location.hash;
    }
    return <Navigate to={`/login?redirect=${encodeURIComponent(destination)}`} replace />;
  }

  // If admin route but user is not admin, redirect to dashboard
  if (requireAdmin && user?.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  const review = user.policyReview === 'required' || user.policyReview === 'unavailable';
  // A reload or Back may restore the same history state. Only a fresh sign-in
  // redirect should ask the server whether this account qualifies.
  const checkInvitation =
    navigation === 'REPLACE' &&
    location.state?.afterSignIn === true &&
    !!user.googleId &&
    !user.blocked &&
    !isSigningOut &&
    !review;

  return (
    <>
      {location.pathname === '/profile' ? (
        <Outlet />
      ) : (
        <PolicyGate key={user.id + location.pathname} required={review} />
      )}
      {checkInvitation && (
        <Suspense fallback={null}>
          <EmailInvitation key={user.id} />
        </Suspense>
      )}
    </>
  );
};

export default ProtectedRoute;
