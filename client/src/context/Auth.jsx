import { createContext, useContext, useEffect, useState } from 'react';
import { patch, post, request } from '../services/api';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    request('/auth/me', { signal: controller.signal }).then(setUser, () => {})
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  const value = {
    user, loading,
    async authenticate(kind, fields) {
      const signedIn = await post('/auth/' + kind, fields);
      setUser(signedIn);
      return signedIn;
    },
    async signOut() { await post('/auth/logout'); setUser(null); },
    clearUser() { setUser(null); },
    async updateProfile(fields) { setUser(await patch('/auth/profile', fields)); },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
