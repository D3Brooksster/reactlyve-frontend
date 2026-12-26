import { type ReactNode, createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { authApi, profileApi } from '../services/api';
import { User } from '../types/user';
import { API_BASE_URL } from '../components/constants/apiRoutes';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  error: string | null;
  login: () => void;
  logout: () => void;
  isAuthenticated: boolean;
  refreshProfile: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const checkAuth = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await profileApi.getProfileMe();
        setUser(response.data);
      } catch (err) {
        console.error('Authentication failed:', err);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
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

  const login = () => {
    setIsLoading(true);
    const loginUrl = `${API_BASE_URL}/auth/google`;
    try {
      const { hostname } = new URL(loginUrl);
      const allowedHosts = ['localhost', 'api.reactlyve.com'];
      if (!allowedHosts.includes(hostname)) {
        throw new Error('Untrusted redirect host');
      }
      window.location.href = loginUrl;
    } catch (err) {
      console.error('Invalid login redirect:', err);
      setError('Unable to start login process.');
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await authApi.logout();
      setUser(null);
    } catch (err) {
      console.error('Logout failed:', err);
      setError('Failed to logout');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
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
