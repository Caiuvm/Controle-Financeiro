import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useForm } from '../hooks/useForm';
import Field, { PasswordInput } from '../components/Field';
import AuthLayout from './AuthLayout';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { values, onChange } = useForm({ email: '', senha: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      await login(values);
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <AuthLayout title="Entrar" subtitle="Acesse sua conta para acompanhar suas finanças."
      footer={<>Ainda não tem conta? <Link to="/cadastro">Cadastre-se</Link></>}>
      <form onSubmit={submit} className="form" noValidate>
        {erro && <div className="alert alert--error" role="alert">{erro}</div>}
        <Field label="E-mail">
          {(id) => <input id={id} name="email" type="email" autoComplete="email" required value={values.email} onChange={onChange} />}
        </Field>
        <Field label="Senha">
          {(id) => <PasswordInput id={id} name="senha" autoComplete="current-password" required value={values.senha} onChange={onChange} />}
        </Field>
        <Link to="/esqueci-senha" className="link-small">Esqueci minha senha</Link>
        <button type="submit" className="btn btn--primary btn--block" disabled={enviando}>
          {enviando ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
    </AuthLayout>
  );
}
