import { useEffect, useState } from "react";
import { StoreApi, UseBoundStore } from "zustand";

import { capture } from "../errorHandler";
import { AuthState } from "../plugins/shared/interfaces/AuthState";
import { Session } from "../plugins/shared/types/Session";

// Typedef for a Zustand store type definition
type Store<T> = UseBoundStore<StoreApi<T>>;

/**
 * Hook for reading and setting authentication state in widgets. Encapsulates client functions for signing in and out
 * Requires a zustand store to maintain authentication state for different widgets
 * Takes a generic parameter defining the shape of a session
 *
 * @param sessionName identifies the token in local storage
 * @param store
 * @returns
 */
export default function useAuth<T extends Session>(
  sessionName: string,
  store: Store<AuthState>,
) {
  const { status: authStatus, setStatus: setAuthStatus } = store();
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>("");

  const getSession = async (): Promise<T | null> => {
    const obj = await browser.storage.local.get(sessionName);
    return typeof obj[sessionName] === "object"
      ? (obj[sessionName] as T)
      : null;
  };

  /**
   * Checks if the user is authenticated by inspecting token expiry
   * @returns
   */
  const checkAuth = async () => {
    const token = await getSession();
    return !!token && token.expires > Date.now();
  };

  useEffect(() => {
    const effect = async () => {
      try {
        const auth = await checkAuth();
        setAuthStatus(auth ? "authenticated" : "unauthenticated");
      } catch (err) {
        capture(err);
        setAuthError("Failed to check authentication status");
        setAuthStatus("unauthenticated");
      } finally {
        setCheckingAuth(false);
      }
    };

    effect();
  }, [setAuthStatus, setCheckingAuth, setAuthError]);

  /**
   * Attempts to authenticate user via an authentication method
   * Saves resulting session in local storage and adjusts state
   * @param authFlow
   */
  const signIn = async (authFlow: () => Promise<T | null>) => {
    setAuthError("");
    setAuthStatus("pending");
    try {
      const session: T | null = await authFlow();
      if (!session) {
        setAuthStatus("unauthenticated");
        return;
      }
      await browser.storage.local.set({ [sessionName]: { ...session } });
      setAuthStatus("authenticated");
    } catch (err) {
      capture(err);
      setAuthError("Failed to authenticate user");
      setAuthStatus("unauthenticated");
    }
  };

  /**
   * Clears session token and runs optional callback onSignOut for side effects
   * @param onSignOut
   */
  const signOut = async (onSignOut?: (session: T) => Promise<void>) => {
    setAuthStatus("pending");
    setAuthError("");
    let removed = false;
    try {
      const session = await getSession();
      await browser.storage.local.remove(sessionName);
      removed = true;
      if (onSignOut && session) {
        await onSignOut(session);
      }
    } catch (error) {
      capture(error);
      setAuthError("Failed to sign out");
    } finally {
      setAuthStatus(removed ? "unauthenticated" : authStatus);
    }
  };

  return { authStatus, authError, getSession, signIn, signOut, checkingAuth };
}
