import { lazy, useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { signInDestination } from '../../utils/signInDestination';
import LoadingSpinner from '../common/LoadingSpinner';

const AccountAgreements = lazy(() => import('../../pages/Signup'));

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
  const { user, isLoading } = useAuth();
  const location = useLocation();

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
    const destination =
      location.pathname === '/create' && location.search.startsWith('?idea=')
        ? signInDestination(location.pathname + location.search)
        : location.pathname;
    return <Navigate to={`/login?redirect=${encodeURIComponent(destination)}`} replace />;
  }

  // If admin route but user is not admin, redirect to dashboard
  if (requireAdmin && user?.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  if (location.pathname === '/profile') return <Outlet />;
  return (
    <PolicyGate
      key={user.id + location.pathname}
      required={user.policyReview === 'required' || user.policyReview === 'unavailable'}
    />
  );
};

export default ProtectedRoute;
