import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import Field from '../components/Field';
import AuthLayout from './AuthLayout';

export default function EsqueciSenha() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setEnviando(true);
    try {
      const res = await api.post('/auth/esqueci-senha', { email });
      setMsg({ type: 'success', text: res.mensagem });
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <AuthLayout title="Recuperar senha" subtitle="Informe seu e-mail para receber o link de redefinição."
      footer={<Link to="/login">Voltar para o login</Link>}>
      <form onSubmit={submit} className="form">
        {msg && <div className={`alert alert--${msg.type}`} role="alert">{msg.text}</div>}
        <Field label="E-mail">
          {(id) => <input id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <button type="submit" className="btn btn--primary btn--block" disabled={enviando}>
          {enviando ? 'Enviando...' : 'Enviar link'}
        </button>
      </form>
    </AuthLayout>
  );
}
