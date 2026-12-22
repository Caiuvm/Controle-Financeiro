import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useToast } from '../contexts/ToastContext';
import Field, { PasswordInput } from '../components/Field';
import AuthLayout from './AuthLayout';

export default function RedefinirSenha() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const token = params.get('token') ?? '';

  const submit = async (e) => {
    e.preventDefault();
    if (senha !== confirmacao) return setErro('As senhas não conferem.');
    setEnviando(true);
    try {
      const res = await api.post('/auth/redefinir-senha', { token, novaSenha: senha });
      toast.success(res.mensagem);
      navigate('/login', { replace: true });
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <AuthLayout title="Nova senha" footer={<Link to="/login">Voltar para o login</Link>}>
      {!token ? (
        <div className="alert alert--error">Link inválido. Solicite uma nova recuperação de senha.</div>
      ) : (
        <form onSubmit={submit} className="form">
          {erro && <div className="alert alert--error" role="alert">{erro}</div>}
          <Field label="Nova senha" hint="Mínimo de 8 caracteres, com letras e números.">
            {(id) => <PasswordInput id={id} autoComplete="new-password" required minLength={8} value={senha} onChange={(e) => setSenha(e.target.value)} />}
          </Field>
          <Field label="Confirmar nova senha">
            {(id) => <PasswordInput id={id} autoComplete="new-password" required value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} />}
          </Field>
          <button type="submit" className="btn btn--primary btn--block" disabled={enviando}>Salvar nova senha</button>
        </form>
      )}
    </AuthLayout>
  );
}
