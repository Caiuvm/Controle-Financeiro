import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../contexts/ToastContext';

/**
 * Mutação padrão: exibe toast de sucesso/erro e invalida os dados financeiros em cache,
 * já que uma movimentação afeta saldos, relatórios, orçamentos e alertas ao mesmo tempo.
 */
export function useApiMutation(mutationFn, { success, onSuccess } = {}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn,
    onSuccess: async (data, vars) => {
      await queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      if (success) toast.success(typeof success === 'function' ? success(data, vars) : success);
      onSuccess?.(data, vars);
    },
    onError: (err) => toast.error(err.message),
  });
}
