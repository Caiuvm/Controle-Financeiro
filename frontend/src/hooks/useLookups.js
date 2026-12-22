import { useQuery } from '@tanstack/react-query';
import { api, qs } from '../api/client';

/** Listas usadas em vários formulários (cache compartilhado pelo React Query). */
export const useContas = (incluirInativas = false) => useQuery({
  queryKey: ['contas', { incluirInativas }],
  queryFn: () => api.get(`/contas${qs({ incluirInativas })}`),
  staleTime: 60_000,
});

export const useCategorias = (tipo, incluirInativas = false) => useQuery({
  queryKey: ['categorias', { tipo, incluirInativas }],
  queryFn: () => api.get(`/categorias${qs({ tipo, incluirInativas })}`),
  staleTime: 5 * 60_000,
});

/** Quem só tem uma conta não precisa escolhê-la a cada lançamento. */
export const contaUnica = (contas) => {
  const ativas = contas.filter((c) => c.ativa);
  return ativas.length === 1 ? ativas[0].id : '';
};
