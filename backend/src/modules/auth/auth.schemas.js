import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('E-mail inválido.').max(254);
const senha = z
  .string()
  .min(8, 'A senha deve ter ao menos 8 caracteres.')
  .max(72, 'A senha deve ter no máximo 72 caracteres.')
  .regex(/[A-Za-z]/, 'A senha deve conter letras.')
  .regex(/\d/, 'A senha deve conter números.');
const nome = z.string().trim().min(2, 'Informe seu nome.').max(120);

export const cadastroSchema = z.object({ nome, email, senha });
export const loginSchema = z.object({ email, senha: z.string().min(1, 'Informe a senha.') });
export const perfilSchema = z.object({ nome, email });
export const alterarSenhaSchema = z.object({ senhaAtual: z.string().min(1), novaSenha: senha });
export const esqueciSenhaSchema = z.object({ email });
export const redefinirSenhaSchema = z.object({ token: z.string().min(20).max(200), novaSenha: senha });
