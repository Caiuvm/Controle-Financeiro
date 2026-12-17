import { useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useForm } from '../hooks/useForm';
import Field from '../components/Field';
import { PageHeader } from '../components/ui';

export default function Perfil() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const perfil = useForm({ nome: user.nome, email: user.email });
  const senha = useForm({ senhaAtual: '', novaSenha: '', confirmacao: '' });
  const [salvando, setSalvando] = useState(null);

  const salvarPerfil = async (e) => {
    e.preventDefault();
    setSalvando('perfil');
    try {
      setUser(await api.put('/auth/perfil', perfil.values));
      toast.success('Dados atualizados.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSalvando(null);
    }
  };

  const salvarSenha = async (e) => {
    e.preventDefault();
    if (senha.values.novaSenha !== senha.values.confirmacao) return toast.error('As senhas não conferem.');
    setSalvando('senha');
    try {
      const res = await api.put('/auth/senha', { senhaAtual: senha.values.senhaAtual, novaSenha: senha.values.novaSenha });
      toast.success(res.mensagem);
      senha.reset();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSalvando(null);
    }
  };

  return (
    <>
      <PageHeader title="Meu perfil" subtitle="Gerencie seus dados de acesso." />
      <div className="grid grid--2">
        <form className="card form" onSubmit={salvarPerfil}>
          <h2 className="card__title">Dados cadastrais</h2>
          <Field label="Nome">{(id) => <input id={id} name="nome" required value={perfil.values.nome} onChange={perfil.onChange} autoComplete="name" />}</Field>
          <Field label="E-mail">{(id) => <input id={id} name="email" type="email" required value={perfil.values.email} onChange={perfil.onChange} autoComplete="email" />}</Field>
          <div className="form-actions">
            <button type="submit" className="btn btn--primary" disabled={salvando === 'perfil'}>Salvar alterações</button>
          </div>
        </form>
        <form className="card form" onSubmit={salvarSenha}>
          <h2 className="card__title">Alterar senha</h2>
          <Field label="Senha atual">{(id) => <input id={id} name="senhaAtual" type="password" required value={senha.values.senhaAtual} onChange={senha.onChange} autoComplete="current-password" />}</Field>
          <Field label="Nova senha" hint="Mínimo de 8 caracteres, com letras e números.">
            {(id) => <input id={id} name="novaSenha" type="password" required minLength={8} value={senha.values.novaSenha} onChange={senha.onChange} autoComplete="new-password" />}
          </Field>
          <Field label="Confirmar nova senha">{(id) => <input id={id} name="confirmacao" type="password" required value={senha.values.confirmacao} onChange={senha.onChange} autoComplete="new-password" />}</Field>
          <div className="form-actions">
            <button type="submit" className="btn btn--primary" disabled={salvando === 'senha'}>Alterar senha</button>
          </div>
        </form>
      </div>
    </>
  );
}
