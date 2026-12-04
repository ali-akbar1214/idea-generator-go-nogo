import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { setUnauthorizedHandler } from "../api/client";
import {
  getProfile,
  loginUser,
  logoutUser,
  registerUser,
  type AuthCredentials,
} from "../api/endpoints";
import type { Profile } from "../api/types";

interface AuthContextValue {
  status: "loading" | "authenticated" | "unauthenticated";
  userEmail: string | null;
  profile: Profile | null;
  isFirstLogin: boolean;
  login: (creds: AuthCredentials) => Promise<{ isNew: boolean }>;
  register: (creds: AuthCredentials) => Promise<{ isNew: boolean }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setProfileState: (profile: Profile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<
    "loading" | "authenticated" | "unauthenticated"
  >("loading");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isFirstLogin, setIsFirstLogin] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const res = await getProfile();
      setProfile(res.profile);
      setIsFirstLogin(Boolean(res.is_new));
      setUserEmail((prev) => prev ?? `${res.profile.user_id}@dossier`);
      setStatus("authenticated");
    } catch {
      setProfile(null);
      setStatus("unauthenticated");
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setProfile(null);
      setUserEmail(null);
      setStatus("unauthenticated");
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(
    async (creds: AuthCredentials) => {
      const session = await loginUser(creds);
      setUserEmail(session.email ?? creds.email);
      const profRes = await getProfile();
      setProfile(profRes.profile);
      const isNew = Boolean(session.is_new || profRes.is_new);
      setIsFirstLogin(isNew);
      setStatus("authenticated");
      return { isNew };
    },
    [],
  );

  const register = useCallback(
    async (creds: AuthCredentials) => {
      const session = await registerUser(creds);
      setUserEmail(session.email ?? creds.email);
      const profRes = await getProfile();
      setProfile(profRes.profile);
      setIsFirstLogin(true);
      setStatus("authenticated");
      return { isNew: true };
    },
    [],
  );

  const logout = useCallback(async () => {
    await logoutUser();
    setProfile(null);
    setUserEmail(null);
    setIsFirstLogin(false);
    setStatus("unauthenticated");
  }, []);

  const setProfileState = useCallback((next: Profile) => {
    setProfile(next);
    setIsFirstLogin(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      userEmail,
      profile,
      isFirstLogin,
      login,
      register,
      logout,
      refreshSession,
      setProfileState,
    }),
    [
      status,
      userEmail,
      profile,
      isFirstLogin,
      login,
      register,
      logout,
      refreshSession,
      setProfileState,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
