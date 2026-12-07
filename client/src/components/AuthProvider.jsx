import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, SESSION_EXPIRED, tokenStore } from '../lib/api';
import { AuthContext } from '../lib/auth-context';
import { closeSocket } from '../lib/socket';
import { FullPageSpinner } from './ui/Spinner';

export default function AuthProvider({ children }) {
  const qc = useQueryClient();
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(tokenStore.get()));

  // Restore the session from a saved token.
  useEffect(() => {
    if (!tokenStore.get()) return;
    api('/auth/me')
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setChecking(false));
  }, []);

  const signOut = useCallback(() => {
    tokenStore.clear();
    closeSocket();
    qc.clear();
    setUser(null);
  }, [qc]);

  useEffect(() => {
    const expired = () => {
      signOut();
      toast.info('Your session expired. Please sign in again.');
    };
    window.addEventListener(SESSION_EXPIRED, expired);
    return () => window.removeEventListener(SESSION_EXPIRED, expired);
  }, [signOut]);

  const value = useMemo(() => {
    const start = (session) => {
      closeSocket();
      qc.clear();
      tokenStore.set(session.token);
      setUser(session.user);
    };
    return {
      user,
      signIn: async (email, password) => start(await api('/auth/login', { method: 'POST', body: { email, password } })),
      signUp: async (name, email, password) => start(await api('/auth/register', { method: 'POST', body: { name, email, password } })),
      startDemo: async () => start(await api('/auth/demo', { method: 'POST' })),
      signOut,
    };
  }, [user, qc, signOut]);

  if (checking) return <FullPageSpinner />;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
