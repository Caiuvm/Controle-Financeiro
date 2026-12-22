import { api } from '../api/client';
import { useConfirm } from '../components/ConfirmDialog';
import { useApiMutation } from './useApiMutation';

/** Pede confirmação e exclui o lançamento. */
export function useExcluirMovimentacao() {
  const confirm = useConfirm();
  const excluir = useApiMutation((id) => api.del(`/movimentacoes/${id}`), { success: 'Movimentação excluída.' });
  return async (mov) => {
    const ok = await confirm({
      title: `Excluir ${mov.tipo}`,
      message: `Excluir "${mov.descricao}"? ${mov.status === 'efetivada' ? 'O saldo da conta será recalculado.' : ''}`,
      confirmText: 'Excluir', danger: true,
    });
    if (ok) excluir.mutate(mov.id);
  };
}
