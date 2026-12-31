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
  refreshProfile: (options?: { ifStale?: boolean }) => Promise<boolean>;
}

const PROFILE_FRESH_MS = 5_000;
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const initialProfile = useRef<ReturnType<typeof profileApi.getProfileMe> | null>(null);
  const pendingRefresh = useRef<Promise<boolean> | null>(null);
  const freshUntil = useRef(0);

  useEffect(() => {
    let active = true;
    const checkAuth = async () => {
      setIsLoading(true);
      setError(null);

      try {
        initialProfile.current ??= profileApi.getProfileMe();
        const response = await initialProfile.current;
        if (active) {
          freshUntil.current = Date.now() + PROFILE_FRESH_MS;
          setUser(response.data);
        }
      } catch (err) {
        if (!active) return;
        console.error('Authentication failed:', err);
        setUser(null);
      } finally {
        if (active) {
          initialProfile.current = null;
          setIsLoading(false);
        }
      }
    };

    checkAuth();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    // The server can discover a new policy while a signed-in tab is open.
    function requireReview() {
      pendingRefresh.current = null;
      freshUntil.current = 0;
      setUser(current => current && { ...current, policyReview: 'required' });
    }
    window.addEventListener('reactlyve:policy-review', requireReview);
    return () => window.removeEventListener('reactlyve:policy-review', requireReview);
  }, []);
  const userId = user?.id;
  const refreshProfile = useCallback(async (options?: { ifStale?: boolean }) => {
    if (!userId) return false;
    // Page mounts may reuse a recent read. Writes and policy reviews always start a new one.
    if (options?.ifStale) {
      if (pendingRefresh.current) return pendingRefresh.current;
      if (Date.now() < freshUntil.current) return true;
    }
    freshUntil.current = 0;
    const request: Promise<boolean> = profileApi.getProfileMe()
      .then(({ data }) => {
        if (pendingRefresh.current !== request || data.id !== userId) return false;
        freshUntil.current = Date.now() + PROFILE_FRESH_MS;
        setUser(previous => (previous?.id === userId ? data : previous));
        return true;
      })
      .catch(() => false);
    pendingRefresh.current = request;
    try {
      return await request;
    } finally {
      if (pendingRefresh.current === request) pendingRefresh.current = null;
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
      freshUntil.current = 0;
      pendingRefresh.current = null;
      // Clear the profile in the same transition as the caller's navigation.
      // Otherwise the protected route can redirect to login before we reach home.
      startTransition(() => setUser(null));
      return true;
    } catch {
      // A confirmed account deletion must never leave a stale profile signed in.
      if (options?.accountDeleted) {
        freshUntil.current = 0;
        pendingRefresh.current = null;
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
