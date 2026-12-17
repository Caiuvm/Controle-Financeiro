import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, clearToken, onUnauthorized } from '../api/client';

const AuthContext = createContext(null);
const ME_KEY = ['me'];

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const { data: user, isLoading } = useQuery({
    queryKey: ME_KEY,
    queryFn: () => api.get('/auth/me').catch((err) => (err.status === 401 ? null : Promise.reject(err))),
    staleTime: Infinity,
    retry: false,
  });

  const clearSession = useCallback(() => {
    clearToken();
    // Atualiza a consulta "me" (observada pelas rotas) e descarta apenas os dados financeiros.
    // Usar queryClient.clear() removeria também a consulta observada e a tela não reagiria.
    queryClient.setQueryData(ME_KEY, null);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
  }, [queryClient]);

  useEffect(() => onUnauthorized(clearSession), [clearSession]);

  const value = useMemo(() => ({
    user,
    isLoading,
    setUser: (u) => queryClient.setQueryData(ME_KEY, u),
    login: async (dados) => queryClient.setQueryData(ME_KEY, await api.post('/auth/login', dados)),
    cadastrar: async (dados) => queryClient.setQueryData(ME_KEY, await api.post('/auth/cadastro', dados)),
    logout: async () => {
      await api.post('/auth/logout').catch(() => {});
      clearSession();
    },
  }), [user, isLoading, queryClient, clearSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
