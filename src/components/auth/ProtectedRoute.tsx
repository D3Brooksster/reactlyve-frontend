import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { signInDestination } from '../../utils/signInDestination';
import LoadingSpinner from '../common/LoadingSpinner';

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

  // If authenticated and proper role, render children
  return <Outlet />;
};

export default ProtectedRoute;