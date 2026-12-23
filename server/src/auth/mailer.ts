import nodemailer from "nodemailer";

import { IS_PRODUCTION } from "./config";
import { maskEmail } from "./crypto";

type AccountEmail = {
  to: string;
  subject: string;
  text: string;
};

const smtpUrl = process.env.SMTP_URL?.trim();
const transport = smtpUrl ? nodemailer.createTransport(smtpUrl) : null;

if (IS_PRODUCTION && !transport) {
  console.warn(
    "[auth][email] SMTP_URL não configurada: confirmação de e-mail e redefinição de senha não serão enviadas."
  );
}

// Sem SMTP_URL o link sai no console, mas só em dev: ele tem o token.
export async function sendAccountEmail(email: AccountEmail) {
  if (transport) {
    try {
      await transport.sendMail({
        from:
          process.env.MAIL_FROM?.trim() ||
          "StageManager <no-reply@localhost>",
        ...email,
      });
    } catch (error) {
      // o cadastro segue mesmo se o e-mail falhar
      console.error(
        `[auth][email] Falha ao enviar para ${maskEmail(email.to)}:`,
        error instanceof Error ? error.message : error
      );
    }
    return;
  }

  console.info(
    `[auth][email] "${email.subject}" para ${maskEmail(email.to)}`
  );

  if (!IS_PRODUCTION) {
    console.info(`[auth][email][dev] ${email.text}`);
  }
}
