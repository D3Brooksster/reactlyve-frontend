import { type ReactNode, createContext, startTransition, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { authApi, profileApi } from '../services/api';
import { User } from '../types/user';
import { API_BASE_URL } from '../components/constants/apiRoutes';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isSigningOut: boolean;
  error: string | null;
  login: (signupAttempt?: string) => void;
  logout: (options?: { accountDeleted: true }) => Promise<boolean>;
  isAuthenticated: boolean;
  refreshProfile: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let active = true;
    const checkAuth = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await profileApi.getProfileMe();
        if (active) setUser(response.data);
      } catch (err) {
        if (!active) return;
        console.error('Authentication failed:', err);
        setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    checkAuth();
    return () => { active = false; };
  }, []);

  const pendingRefresh = useRef(0);
  useEffect(() => {
    // The server can discover a new policy while a signed-in tab is open.
    function requireReview() {
      pendingRefresh.current++;
      setUser(current => current && { ...current, policyReview: 'required' });
    }
    window.addEventListener('reactlyve:policy-review', requireReview);
    return () => window.removeEventListener('reactlyve:policy-review', requireReview);
  }, []);
  const userId = user?.id;
  const refreshProfile = useCallback(async () => {
    if (!userId) return false;
    const request = ++pendingRefresh.current;
    try {
      const { data } = await profileApi.getProfileMe();
      if (request !== pendingRefresh.current || data.id !== userId) return false;
      setUser(previous => (previous?.id === userId ? data : previous));
      return true;
    } catch {
      // A background refresh must not clear a draft or interrupt link delivery.
      return false;
    }
  }, [userId]);

  const login = (signupAttempt?: string) => {
    setIsLoading(true);
    try {
      const loginUrl = new URL(`${API_BASE_URL}/auth/google`);
      const allowedHosts = ['localhost', 'api.reactlyve.com'];
      if (!allowedHosts.includes(loginUrl.hostname)) {
        throw new Error('Untrusted redirect host');
      }
      if (signupAttempt) loginUrl.searchParams.set('signup', signupAttempt);
      window.location.href = loginUrl.href;
    } catch (err) {
      console.error('Invalid login redirect:', err);
      setError('Unable to start login process.');
      setIsLoading(false);
    }
  };

  const logout = async (options?: { accountDeleted: true }) => {
    // Keep protected pages and unsaved drafts mounted if the request fails.
    setIsSigningOut(true);
    setError(null);
    try {
      await authApi.logout();
      // Clear the profile in the same transition as the caller's navigation.
      // Otherwise the protected route can redirect to login before we reach home.
      startTransition(() => setUser(null));
      return true;
    } catch {
      // A confirmed account deletion must never leave a stale profile signed in.
      if (options?.accountDeleted) {
        setUser(null);
        setError('Account deleted. We couldn’t confirm that your session cookie was cleared.');
      } else {
        setError('We couldn’t confirm sign-out. You may still be signed in.');
      }
      return false;
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isSigningOut,
        error,
        login,
        logout,
        isAuthenticated: !!user,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
