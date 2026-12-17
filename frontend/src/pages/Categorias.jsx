import { useState } from 'react';
import { api } from '../api/client';
import { useApiMutation } from '../hooks/useApiMutation';
import { useCategorias } from '../hooks/useLookups';
import { useConfirm } from '../components/ConfirmDialog';
import { useForm } from '../hooks/useForm';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import Field from '../components/Field';
import { PageHeader, Badge, CategoryDot, ErrorState, PageLoader } from '../components/ui';

function CategoriaForm({ inicial, tipoPadrao, onSubmit, onCancel, saving }) {
  const { values, onChange } = useForm({ nome: inicial?.nome ?? '', tipo: inicial?.tipo ?? tipoPadrao, cor: inicial?.cor ?? '#0f766e' });
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); onSubmit(values); }}>
      <Field label="Nome">{(id) => <input id={id} name="nome" required maxLength={60} value={values.nome} onChange={onChange} autoFocus />}</Field>
      <div className="form-row">
        <Field label="Tipo">
          {(id) => (
            <select id={id} name="tipo" value={values.tipo} onChange={onChange} disabled={!!inicial}>
              <option value="despesa">Despesa</option>
              <option value="receita">Receita</option>
            </select>
          )}
        </Field>
        <Field label="Cor">{(id) => <input id={id} type="color" name="cor" value={values.cor} onChange={onChange} className="input-color" />}</Field>
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={saving}>Salvar</button>
      </div>
    </form>
  );
}

function Lista({ titulo, itens, onEdit, onToggle, onDelete }) {
  return (
    <section className="card">
      <h2 className="card__title">{titulo}</h2>
      <ul className="list">
        {itens.map((c) => (
          <li key={c.id} className={`list__item ${c.ativa ? '' : 'is-inactive'}`}>
            <CategoryDot color={c.cor} />
            <div className="list__main"><span className="truncate">{c.nome}</span></div>
            <div className="list__side">
              {c.predefinida && <Badge>Padrão</Badge>}
              {!c.ativa && <Badge tone="warn">Inativa</Badge>}
              {!c.predefinida && (
                <>
                  <button type="button" className="btn-icon" aria-label={`Editar ${c.nome}`} onClick={() => onEdit(c)}><Icon name="edit" size={16} /></button>
                  <button type="button" className="btn-icon" aria-label={c.ativa ? `Desativar ${c.nome}` : `Reativar ${c.nome}`}
                    title={c.ativa ? 'Desativar' : 'Reativar'} onClick={() => onToggle(c)}><Icon name="power" size={16} /></button>
                  <button type="button" className="btn-icon btn-icon--danger" aria-label={`Excluir ${c.nome}`} onClick={() => onDelete(c)}><Icon name="trash" size={16} /></button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Categorias() {
  const confirm = useConfirm();
  const [modal, setModal] = useState(null);
  const { data = [], isLoading, error, refetch } = useCategorias(undefined, true);
  const close = () => setModal(null);

  const salvar = useApiMutation(
    ({ id, tipo, ...d }) => (id ? api.put(`/categorias/${id}`, d) : api.post('/categorias', { ...d, tipo })),
    { success: 'Categoria salva.', onSuccess: close },
  );
  const toggle = useApiMutation((c) => api.patch(`/categorias/${c.id}/status`, { ativa: !c.ativa }), {
    success: (_d, c) => (c.ativa ? 'Categoria desativada.' : 'Categoria reativada.'),
  });
  const excluir = useApiMutation((id) => api.del(`/categorias/${id}`), { success: 'Categoria excluída.' });

  const onDelete = async (c) => {
    if (await confirm({ title: 'Excluir categoria', message: `Excluir "${c.nome}"? Se houver movimentações vinculadas, desative-a em vez de excluir.`, confirmText: 'Excluir', danger: true })) {
      excluir.mutate(c.id);
    }
  };

  const props = { onEdit: (c) => setModal({ cat: c }), onToggle: (c) => toggle.mutate(c), onDelete };

  return (
    <>
      <PageHeader title="Categorias" subtitle="Organize suas receitas e despesas. Categorias padrão não podem ser alteradas.">
        <button type="button" className="btn btn--primary" onClick={() => setModal({})}><Icon name="plus" size={18} /> Nova categoria</button>
      </PageHeader>
      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {!isLoading && (
        <div className="grid grid--2">
          <Lista titulo="Despesas" itens={data.filter((c) => c.tipo === 'despesa')} {...props} />
          <Lista titulo="Receitas" itens={data.filter((c) => c.tipo === 'receita')} {...props} />
        </div>
      )}
      <Modal open={!!modal} title={modal?.cat ? 'Editar categoria' : 'Nova categoria'} onClose={close} size="sm">
        {modal && (
          <CategoriaForm key={modal.cat?.id ?? 'nova'} inicial={modal.cat} tipoPadrao="despesa" saving={salvar.isPending}
            onCancel={close} onSubmit={(d) => salvar.mutate({ id: modal.cat?.id, ...d })} />
        )}
      </Modal>
    </>
  );
}
