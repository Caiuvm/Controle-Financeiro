import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { db } from '../../db/index.js';
import { AppError } from '../../utils/AppError.js';
import { sendMail } from '../../utils/mailer.js';

const PUBLIC_FIELDS = 'id, nome, email, versao_token, criado_em';
const RESET_TTL_MIN = 60;
const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
const hashPassword = (senha) => bcrypt.hash(senha, env.bcryptRounds); // RNF03

// Hash fixo usado para equalizar o tempo de resposta quando o e-mail não existe.
const DUMMY_HASH = bcrypt.hashSync('senha-inexistente-0', 4);

export async function cadastrar({ nome, email, senha }) {
  const [existe] = await db.query('SELECT 1 FROM usuarios WHERE lower(email) = $1', [email]);
  if (existe) throw AppError.conflict('Este e-mail já está cadastrado.');
  const senhaHash = await hashPassword(senha);
  return db.tx(async (tx) => {
    const [user] = await tx.query(
      `INSERT INTO usuarios (nome, email, senha_hash) VALUES ($1, $2, $3) RETURNING ${PUBLIC_FIELDS}`,
      [nome, email, senhaHash],
    );
    // Todo usuário começa com uma carteira, para já conseguir lançar movimentações.
    await tx.query(
      `INSERT INTO contas (usuario_id, nome, tipo, saldo_inicial) VALUES ($1, 'Carteira', 'dinheiro', 0)`,
      [user.id],
    );
    return user;
  });
}

export async function autenticar({ email, senha }) {
  const [row] = await db.query(
    `SELECT ${PUBLIC_FIELDS}, senha_hash FROM usuarios WHERE lower(email) = $1`,
    [email],
  );
  const ok = await bcrypt.compare(senha, row?.senha_hash ?? DUMMY_HASH);
  if (!row || !ok) throw AppError.unauthorized('E-mail ou senha inválidos.');
  const { senha_hash: _omit, ...user } = row;
  return user;
}

export async function obterPerfil(usuarioId) {
  const [user] = await db.query(`SELECT ${PUBLIC_FIELDS} FROM usuarios WHERE id = $1`, [usuarioId]);
  if (!user) throw AppError.notFound('Usuário não encontrado.');
  return user;
}

export async function atualizarPerfil(usuarioId, { nome, email }) {
  const [conflito] = await db.query(
    'SELECT 1 FROM usuarios WHERE lower(email) = $1 AND id <> $2',
    [email, usuarioId],
  );
  if (conflito) throw AppError.conflict('Este e-mail já está em uso.');
  const [user] = await db.query(
    `UPDATE usuarios SET nome = $2, email = $3 WHERE id = $1 RETURNING ${PUBLIC_FIELDS}`,
    [usuarioId, nome, email],
  );
  return user;
}

export async function alterarSenha(usuarioId, { senhaAtual, novaSenha }) {
  const [row] = await db.query('SELECT senha_hash FROM usuarios WHERE id = $1', [usuarioId]);
  if (!row || !(await bcrypt.compare(senhaAtual, row.senha_hash))) {
    throw AppError.badRequest('A senha atual está incorreta.');
  }
  const [user] = await db.query(
    `UPDATE usuarios SET senha_hash = $2, versao_token = versao_token + 1
      WHERE id = $1 RETURNING ${PUBLIC_FIELDS}`,
    [usuarioId, await hashPassword(novaSenha)],
  );
  return user;
}

/** Gera um token de uso único; responde igual exista ou não o e-mail (evita enumeração). */
export async function solicitarRedefinicao({ email }) {
  const [user] = await db.query('SELECT id, nome, email FROM usuarios WHERE lower(email) = $1', [email]);
  if (!user) return;

  const token = crypto.randomBytes(32).toString('hex');
  await db.tx(async (tx) => {
    await tx.query('DELETE FROM redefinicoes_senha WHERE usuario_id = $1 AND usado_em IS NULL', [user.id]);
    await tx.query(
      `INSERT INTO redefinicoes_senha (usuario_id, token_hash, expira_em)
       VALUES ($1, $2, now() + make_interval(mins => $3))`,
      [user.id, sha256(token), RESET_TTL_MIN],
    );
  });

  const link = `${env.appUrl}/redefinir-senha?token=${token}`;
  await sendMail({
    to: user.email,
    subject: 'Redefinição de senha — Controle Financeiro',
    text: `Olá, ${user.nome}!\n\nPara redefinir sua senha acesse: ${link}\n\nO link expira em ${RESET_TTL_MIN} minutos.`,
  });
}

export async function redefinirSenha({ token, novaSenha }) {
  const novaHash = await hashPassword(novaSenha);
  return db.tx(async (tx) => {
    const [reset] = await tx.query(
      `UPDATE redefinicoes_senha SET usado_em = now()
        WHERE token_hash = $1 AND usado_em IS NULL AND expira_em > now()
        RETURNING usuario_id`,
      [sha256(token)],
    );
    if (!reset) throw AppError.badRequest('Link de redefinição inválido ou expirado.');
    await tx.query(
      'UPDATE usuarios SET senha_hash = $2, versao_token = versao_token + 1 WHERE id = $1',
      [reset.usuario_id, novaHash],
    );
  });
}
