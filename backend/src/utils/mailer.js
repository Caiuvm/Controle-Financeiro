import { env } from '../config/env.js';

/**
 * Envio de e-mails. Nesta versão as mensagens são registradas no console do
 * servidor; para produção, substitua a implementação por um provedor SMTP/API
 * (ex.: nodemailer, SES, SendGrid) mantendo a mesma assinatura.
 */
const outbox = [];

export async function sendMail({ to, subject, text }) {
  if (env.isTest) {
    outbox.push({ to, subject, text });
    return;
  }
  console.info(`\n📧 E-mail para ${to}\nAssunto: ${subject}\n${text}\n`);
}

/** Apenas para testes automatizados. */
export const testOutbox = outbox;
