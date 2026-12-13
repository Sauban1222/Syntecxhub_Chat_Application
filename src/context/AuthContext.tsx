import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { authApi, setInMemoryAuthToken } from '../services/api';
import { disconnectSocket } from '../socket/socketClient';
import type { SelfUser } from '../types/chat';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  user: SelfUser | null;
  token: string | null;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<SelfUser>;
  register: (payload: {
    name: string;
    username: string;
    email: string;
    password: string;
    confirmPassword: string;
    avatar?: string;
  }) => Promise<SelfUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  updateUserState: (updated: SelfUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SelfUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { setTheme } = useTheme();

  const applyAuthenticatedUser = useCallback(
    (nextUser: SelfUser, nextToken: string | null) => {
      setUser(nextUser);
      if (nextToken !== null) {
        setToken(nextToken);
        setInMemoryAuthToken(nextToken);
      }
      if (nextUser.themePreference === 'dark' || nextUser.themePreference === 'light') {
        setTheme(nextUser.themePreference);
      }
    },
    [setTheme]
  );

  const refreshMe = useCallback(async () => {
    try {
      const data = await authApi.session();
      if (data.authenticated && data.user) {
        setUser(data.user);
        if (data.user.themePreference === 'dark' || data.user.themePreference === 'light') {
          setTheme(data.user.themePreference);
        }
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
      setToken(null);
      setInMemoryAuthToken(null);
    } finally {
      setIsLoading(false);
    }
  }, [setTheme]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const data = await authApi.login({ identifier, password });
      applyAuthenticatedUser(data.user, data.token);
      return data.user;
    },
    [applyAuthenticatedUser]
  );

  const register = useCallback(
    async (payload: {
      name: string;
      username: string;
      email: string;
      password: string;
      confirmPassword: string;
      avatar?: string;
    }) => {
      const data = await authApi.register(payload);
      applyAuthenticatedUser(data.user, data.token);
      return data.user;
    },
    [applyAuthenticatedUser]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore logout error if session already expired
    } finally {
      disconnectSocket();
      setUser(null);
      setToken(null);
      setInMemoryAuthToken(null);
    }
  }, []);

  const updateUserState = useCallback((updated: SelfUser) => {
    setUser(updated);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        logout,
        refreshMe,
        updateUserState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
