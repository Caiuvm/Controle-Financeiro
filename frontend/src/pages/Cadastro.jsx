import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useForm } from '../hooks/useForm';
import Field, { PasswordInput } from '../components/Field';
import AuthLayout from './AuthLayout';

export default function Cadastro() {
  const { cadastrar } = useAuth();
  const navigate = useNavigate();
  const { values, onChange } = useForm({ nome: '', email: '', senha: '', confirmacao: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (values.senha !== values.confirmacao) return setErro('As senhas não conferem.');
    setErro('');
    setEnviando(true);
    try {
      const { confirmacao: _c, ...dados } = values;
      await cadastrar(dados);
      navigate('/', { replace: true });
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <AuthLayout title="Criar conta" subtitle="Comece a organizar suas finanças em poucos minutos."
      footer={<>Já tem conta? <Link to="/login">Entrar</Link></>}>
      <form onSubmit={submit} className="form" noValidate>
        {erro && <div className="alert alert--error" role="alert">{erro}</div>}
        <Field label="Nome">
          {(id) => <input id={id} name="nome" autoComplete="name" required value={values.nome} onChange={onChange} />}
        </Field>
        <Field label="E-mail">
          {(id) => <input id={id} name="email" type="email" autoComplete="email" required value={values.email} onChange={onChange} />}
        </Field>
        <Field label="Senha" hint="Mínimo de 8 caracteres, com letras e números.">
          {(id) => <PasswordInput id={id} name="senha" autoComplete="new-password" required minLength={8} value={values.senha} onChange={onChange} />}
        </Field>
        <Field label="Confirmar senha">
          {(id) => <PasswordInput id={id} name="confirmacao" autoComplete="new-password" required value={values.confirmacao} onChange={onChange} />}
        </Field>
        <button type="submit" className="btn btn--primary btn--block" disabled={enviando}>
          {enviando ? 'Criando conta...' : 'Criar conta'}
        </button>
      </form>
    </AuthLayout>
  );
}
