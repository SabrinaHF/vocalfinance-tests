import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { clearToken, loadToken, saveToken } from "../services/authStorage";
import { getMe, login, logout, register } from "../services/authService";
import { setAuthToken, setUnauthorizedHandler } from "../services/api";
import { ApiError } from "../types/ApiError";
import type { AuthResponse, AuthUser } from "../types/Auth";

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthProviderProps = {
  children: ReactNode;
};

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const forgetSession = useCallback(async () => {
    await clearToken().catch(() => undefined);
    setAuthToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      forgetSession();
    });

    return () => setUnauthorizedHandler(null);
  }, [forgetSession]);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      const token = await loadToken();

      if (!isMounted) {
        return;
      }

      if (!token) {
        setIsLoading(false);
        return;
      }

      setAuthToken(token);

      try {
        const currentUser = await getMe();

        if (isMounted) {
          setUser(currentUser);
        }
      } catch (error) {
        setAuthToken(null);

        if (error instanceof ApiError && error.status === 401) {
          await clearToken().catch(() => undefined);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    restoreSession().catch(() => {
      if (isMounted) {
        setIsLoading(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoading && !user) {
      setAuthToken(null);
    }
  }, [isLoading, user]);

  const startSession = async (response: AuthResponse) => {
    await saveToken(response.token);
    setAuthToken(response.token);
    setUser(response.user);
  };

  const signIn = async (username: string, password: string) => {
    const response = await login(username, password);
    await startSession(response);
  };

  const signUp = async (username: string, password: string) => {
    const response = await register(username, password);
    await startSession(response);
  };

  const signOut = async () => {
    await logout().catch(() => undefined);
    await forgetSession();
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
