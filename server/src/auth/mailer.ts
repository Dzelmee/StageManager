import nodemailer from "nodemailer";

import { IS_PRODUCTION } from "./config";
import { maskEmail } from "./crypto";

type AccountEmail = {
  to: string;
  subject: string;
  text: string;
};

function createTransport() {
  const smtpUrl = process.env.SMTP_URL?.trim();

  if (!smtpUrl) {
    return null;
  }

  let url: URL;

  try {
    url = new URL(smtpUrl);
  } catch {
    // o erro original traz a URL inteira, com a senha
    console.error("[auth][email] SMTP_URL inválida, nada será enviado.");
    return null;
  }

  const defaults: Record<string, string> = {
    connectionTimeout: "10000",
    greetingTimeout: "10000",
    socketTimeout: "20000",
  };

  if (IS_PRODUCTION && url.protocol === "smtp:") {
    defaults.requireTLS = "true";
  }

  for (const [key, value] of Object.entries(defaults)) {
    if (!url.searchParams.has(key)) {
      url.searchParams.set(key, value);
    }
  }

  return nodemailer.createTransport(url.toString());
}

const transport = createTransport();

if (IS_PRODUCTION && !transport) {
  console.warn(
    "[auth][email] Sem SMTP: confirmação de e-mail e redefinição de senha não serão enviadas."
  );
}

// Sem SMTP_URL o link sai no console, mas só em dev: ele tem o token.
export async function sendAccountEmail(email: AccountEmail): Promise<boolean> {
  if (transport) {
    try {
      await transport.sendMail({
        from:
          process.env.MAIL_FROM?.trim() ||
          "StageManager <no-reply@localhost>",
        ...email,
      });
      return true;
    } catch (error) {
      console.error(
        `[auth][email] Falha ao enviar para ${maskEmail(email.to)}:`,
        error instanceof Error ? error.message : error
      );
      return false;
    }
  }

  console.info(
    `[auth][email] "${email.subject}" para ${maskEmail(email.to)}`
  );

  if (!IS_PRODUCTION) {
    console.info(`[auth][email][dev] ${email.text}`);
  }

  return !IS_PRODUCTION;
}
