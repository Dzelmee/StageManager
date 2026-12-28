import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseSmtpUrl } from "./smtpUrl";

describe("parseSmtpUrl", () => {
  it("usa porta 587 em smtp:// e 465 em smtps://", () => {
    assert.deepEqual(parseSmtpUrl("smtp://mail.exemplo.com"), {
      host: "mail.exemplo.com",
      port: 587,
      secure: false,
    });
    assert.deepEqual(parseSmtpUrl("smtps://mail.exemplo.com"), {
      host: "mail.exemplo.com",
      port: 465,
      secure: true,
    });
  });

  it("lê usuário, senha e porta informados", () => {
    assert.deepEqual(parseSmtpUrl("smtp://user:senha@mail.exemplo.com:2525"), {
      host: "mail.exemplo.com",
      port: 2525,
      secure: false,
      auth: { user: "user", pass: "senha" },
    });
  });

  it("aceita senha com símbolos que quebrariam new URL()", () => {
    const settings = parseSmtpUrl("smtp://user:a/b#c?d@mail.exemplo.com");

    assert.equal(settings?.host, "mail.exemplo.com");
    assert.deepEqual(settings?.auth, { user: "user", pass: "a/b#c?d" });
  });

  it("decodifica usuário e senha com %", () => {
    const settings = parseSmtpUrl("smtp://user%40mail.com:p%40ss@mail.exemplo.com");

    assert.deepEqual(settings?.auth, { user: "user@mail.com", pass: "p@ss" });
  });

  it("tira o prefixo SMTP_URL= e as aspas coladas junto", () => {
    const settings = parseSmtpUrl('SMTP_URL="smtps://mail.exemplo.com"');

    assert.equal(settings?.secure, true);
    assert.equal(settings?.host, "mail.exemplo.com");
  });

  it("recusa texto que não é uma URL SMTP", () => {
    for (const value of ["", "http://mail.exemplo.com", "mail.exemplo.com"]) {
      assert.equal(parseSmtpUrl(value), null);
    }
  });

  it("recusa credencial sem usuário", () => {
    assert.equal(parseSmtpUrl("smtp://:senha@mail.exemplo.com"), null);
    assert.equal(parseSmtpUrl("smtp://user@mail.exemplo.com"), null);
  });
});
