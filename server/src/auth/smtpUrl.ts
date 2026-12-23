export type SmtpSettings = {
  host: string;
  port: number;
  secure: boolean;
  auth?: { user: string; pass: string };
};

function decode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// new URL() quebra quando a senha tem / # ou ?, e as chaves dos provedores
// são coladas sem codificar. Por isso o host é lido a partir do último @.
export function parseSmtpUrl(raw: string): SmtpSettings | null {
  const value = raw
    .trim()
    .replace(/^SMTP_URL\s*=\s*/, "")
    .replace(/^(["'])(.*)\1$/s, "$2")
    .trim();

  const match =
    /^(smtps?):\/\/(?:(.*)@)?([a-z0-9.-]+)(?::(\d{1,5}))?\/?$/is.exec(value);

  if (!match) {
    return null;
  }

  const secure = match[1].toLowerCase() === "smtps";
  const settings: SmtpSettings = {
    host: match[3],
    port: match[4] ? Number(match[4]) : secure ? 465 : 587,
    secure,
  };

  if (match[2] !== undefined) {
    const separator = match[2].indexOf(":");

    if (separator < 1) {
      return null;
    }

    settings.auth = {
      user: decode(match[2].slice(0, separator).trim()),
      pass: decode(match[2].slice(separator + 1).trim()),
    };
  }

  return settings;
}
