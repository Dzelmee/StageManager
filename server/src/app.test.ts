import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import path from "node:path";
import { after, before, describe, it } from "node:test";

import type { Server } from "node:http";
import { resetRateLimits } from "./auth/rateLimit";
import { parseSmtpUrl } from "./auth/smtpUrl";

/**
 * Testes de integração da API.
 *
 * Usam um banco separado (`stagemanager_test`) para não apagar os dados
 * de desenvolvimento. O banco é criado e migrado automaticamente.
 *
 * Toda rota de dados exige sessão: os testes criam uma conta real pelo
 * endpoint /api/auth/register e reaproveitam o cookie HttpOnly.
 */

const defaultUrl =
  "postgresql://postgres:postgres@localhost:5432/stagemanager?schema=public";

const databaseUrl = process.env.DATABASE_URL ?? defaultUrl;

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  databaseUrl.replace(
    /\/stagemanager(\?|$)/,
    "/stagemanager_test$1"
  );

process.env.DATABASE_URL = testDatabaseUrl;

// SMTP de mentira: só guarda o que recebeu
const inbox: string[] = [];
let rejectMail = false;

const smtp = createServer((socket) => {
  let buffer = "";
  let message: string[] | null = null;

  socket.write("220 teste\r\n");
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    const lines = buffer.split("\r\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (message) {
        if (line === ".") {
          inbox.push(message.join("\r\n"));
          message = null;
          socket.write("250 ok\r\n");
        } else {
          message.push(line);
        }
      } else if (line === "DATA") {
        message = [];
        socket.write("354 manda\r\n");
      } else if (line.startsWith("RCPT") && rejectMail) {
        socket.write("550 recusado\r\n");
      } else if (line === "QUIT") {
        socket.end("221 tchau\r\n");
      } else {
        socket.write("250 ok\r\n");
      }
    }
  });
});

function decodeMail(raw: string) {
  const split = raw.indexOf("\r\n\r\n");
  const body = raw.slice(split + 4);

  if (/transfer-encoding: base64/i.test(raw.slice(0, split))) {
    return Buffer.from(body, "base64").toString("utf8");
  }

  const bytes = body
    .replace(/=\r\n/g, "")
    .replace(/=([0-9A-F]{2})/g, (_match, hex: string) =>
      String.fromCharCode(parseInt(hex, 16))
    );
  return Buffer.from(bytes, "latin1").toString("utf8");
}

async function waitForMail(to: string, pattern: RegExp) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    for (const raw of inbox) {
      const match = raw.includes(to) ? decodeMail(raw).match(pattern) : null;
      if (match) return match[1];
    }
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  throw new Error(`Nenhum e-mail para ${to} com ${pattern}`);
}

let server: Server;
let baseUrl: string;
let prisma: typeof import("./lib/prisma").prisma;

type ApiResponse<T = unknown> = {
  status: number;
  body: T;
};

type Cookie = string | null;

async function api<T = unknown>(
  route: string,
  init?: RequestInit,
  cookie: Cookie = null
): Promise<ApiResponse<T> & { cookie: Cookie }> {
  const headers = new Headers(init?.headers);

  if (init?.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (cookie) {
    headers.set("Cookie", cookie);
  }

  const response = await fetch(`${baseUrl}${route}`, {
    ...init,
    headers,
  });

  const text = await response.text();

  const setCookie =
    response.headers.getSetCookie?.()[0] ??
    response.headers.get("set-cookie") ??
    null;

  return {
    status: response.status,
    body: (text ? JSON.parse(text) : null) as T,
    cookie: setCookie ? setCookie.split(";")[0] : null,
  };
}

async function ensureTestDatabase() {
  const { Client } = await import("pg");

  const url = new URL(testDatabaseUrl);
  const databaseName = url.pathname.replace(/^\//, "");

  // `?schema=public` é específico do Prisma; o driver `pg` não usa.
  url.search = "";
  url.pathname = "/postgres";

  const client = new Client({ connectionString: url.toString() });

  await client.connect();

  try {
    const result = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [databaseName]
    );

    if (result.rowCount === 0) {
      await client.query(`CREATE DATABASE "${databaseName}"`);
    }
  } finally {
    await client.end();
  }
}

function runMigrations() {
  // Executa o CLI do Prisma pelo Node. `execFileSync` em `.cmd`
  // falha com EINVAL em versões recentes do Node no Windows.
  const cli = path.join(
    process.cwd(),
    "node_modules",
    "prisma",
    "build",
    "index.js"
  );

  execFileSync(process.execPath, [cli, "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
    stdio: "pipe",
  });
}

async function cleanDatabase() {
  await prisma.setlistSong.deleteMany();
  await prisma.setlist.deleteMany();
  await prisma.technicalFile.deleteMany();
  await prisma.equipment.deleteMany();
  await prisma.show.deleteMany();
  await prisma.song.deleteMany();
  await prisma.bandMember.deleteMany();
  await prisma.band.deleteMany();
  await prisma.authEvent.deleteMany();
  await prisma.accountToken.deleteMany();
  await prisma.oAuthAccount.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();
}

type RegisteredAccount = {
  cookie: string;
  user: { id: string; name: string; email: string; bandId: number };
};

let accountCounter = 0;

async function registerAccount(): Promise<RegisteredAccount> {
  accountCounter += 1;
  // a suíte cria mais contas que o limite de cadastros por IP permite
  resetRateLimits();

  const email = `teste${accountCounter}.${Date.now()}@stagemanager.test`;
  const response = await api<{
    user: RegisteredAccount["user"];
  }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      name: `Músico ${accountCounter}`,
      email,
      password: "senhaSegura123",
      acceptedTerms: true,
      acceptedPrivacy: true,
    }),
  });

  assert.equal(response.status, 201);
  assert.ok(response.cookie, "registro deve criar cookie de sessão");
  assert.equal(response.body.user.email, email);

  return { cookie: response.cookie, user: response.body.user };
}

before(async () => {
  await ensureTestDatabase();
  runMigrations();

  await new Promise<void>((resolve) => {
    smtp.listen(0, "127.0.0.1", resolve);
  });
  process.env.SMTP_URL = `smtp://127.0.0.1:${(smtp.address() as AddressInfo).port}`;

  const [{ default: app }, prismaModule] = await Promise.all([
    import("./app"),
    import("./lib/prisma"),
  ]);

  prisma = prismaModule.prisma;

  await cleanDatabase();

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const address = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

after(async () => {
  smtp.close();

  if (prisma) {
    await cleanDatabase();
    await prisma.$disconnect();
  }

  if (!server) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe("GET /api/health", () => {
  it("responde que a API está no ar", async () => {
    const response = await api<{ status: string }>("/api/health");

    assert.equal(response.status, 200);
    assert.equal(response.body.status, "ok");
  });
});

describe("corpo inválido", () => {
  it("responde 400 em JSON quando o corpo não é JSON válido", async () => {
    const response = await api<{ error: string }>("/api/auth/login", {
      method: "POST",
      body: "{ email: ",
    });

    assert.equal(response.status, 400);
    assert.equal(response.body.error, "JSON inválido no corpo da requisição.");
  });
});

describe("rotas inexistentes", () => {
  it("responde 404 em JSON para uma rota /api que não existe", async () => {
    const { cookie } = await registerAccount();

    const response = await api<{ error: string }>(
      "/api/nao-existe",
      {},
      cookie
    );

    assert.equal(response.status, 404);
    assert.equal(response.body.error, "Rota não encontrada.");
  });
});

describe("autenticação", () => {
  it("bloqueia rotas de dados sem sessão", async () => {
    const response = await api<{ error: string }>("/api/songs");

    assert.equal(response.status, 401);
    assert.equal(response.body.error, "Faça login para continuar.");
  });

  it("cria conta e workspace no cadastro", async () => {
    const account = await registerAccount();

    const me = await api<{
      user: { bandId: number; email: string };
    }>("/api/auth/me", undefined, account.cookie);

    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, account.user.email);
    assert.equal(me.body.user.bandId, account.user.bandId);

    const bands = await api<Array<{ id: number; name: string }>>(
      "/api/bands",
      undefined,
      account.cookie
    );

    assert.equal(bands.status, 200);
    assert.equal(bands.body.length, 1);
    assert.equal(bands.body[0].id, account.user.bandId);
  });

  it("faz login com e-mail e senha", async () => {
    const account = await registerAccount();

    const login = await api<{ user: { id: string } }>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({
          email: account.user.email,
          password: "senhaSegura123",
        }),
      }
    );

    assert.equal(login.status, 200);
    assert.equal(login.body.user.id, account.user.id);
    assert.ok(login.cookie);
  });

  it("rejeita senha incorreta", async () => {
    const account = await registerAccount();

    const login = await api<{ error: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: account.user.email,
        password: "senhaErrada123",
      }),
    });

    assert.equal(login.status, 401);
    assert.equal(login.body.error, "E-mail ou senha inválidos.");
  });
});

describe("limite de tentativas de login", () => {
  it("responde 429 com Retry-After depois de 10 tentativas", async () => {
    resetRateLimits();

    const attempt = () =>
      fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "limite@stagemanager.test",
          password: "senhaErrada123",
        }),
      });

    for (let index = 0; index < 10; index++) {
      assert.equal((await attempt()).status, 401);
    }

    const blocked = await attempt();

    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  });
});

describe("POST /api/songs", () => {
  it("salva o status enviado no cadastro", async () => {
    const { cookie } = await registerAccount();

    const song = await api<{ status: string }>(
      "/api/songs",
      {
        method: "POST",
        body: JSON.stringify({ title: "Nova no ensaio", status: "Ensaiando" }),
      },
      cookie
    );

    assert.equal(song.status, 201);
    assert.equal(song.body.status, "Ensaiando");
  });

  it("responde 400 sem título ou com status inválido", async () => {
    const { cookie } = await registerAccount();

    const bodies = [
      {},
      { title: "   " },
      { title: 123 },
      { title: "Status errado", status: "Qualquer coisa" },
    ];

    for (const body of bodies) {
      const response = await api(
        "/api/songs",
        { method: "POST", body: JSON.stringify(body) },
        cookie
      );

      assert.equal(response.status, 400, JSON.stringify(body));
    }
  });

  it("responde 400 quando bpm não é número", async () => {
    const { cookie } = await registerAccount();

    const song = await api<{ error: string }>(
      "/api/songs",
      {
        method: "POST",
        body: JSON.stringify({ title: "BPM errado", bpm: "120" }),
      },
      cookie
    );

    assert.equal(song.status, 400);
    assert.equal(song.body.error, "bpm deve ser um inteiro não negativo.");
  });

  it("remove espaços extras e grava texto vazio como null", async () => {
    const { cookie } = await registerAccount();

    const song = await api<{
      artist: string | null;
      key: string | null;
      tuning: string | null;
    }>(
      "/api/songs",
      {
        method: "POST",
        body: JSON.stringify({
          title: "Com espaços",
          artist: "  Banda X  ",
          key: "   ",
          tuning: " Drop D ",
        }),
      },
      cookie
    );

    assert.equal(song.status, 201);
    assert.equal(song.body.artist, "Banda X");
    assert.equal(song.body.key, null);
    assert.equal(song.body.tuning, "Drop D");
  });
});

describe("limites numéricos", () => {
  it("responde 400 quando o número não cabe na coluna do banco", async () => {
    const account = await registerAccount();

    const song = await api(
      "/api/songs",
      {
        method: "POST",
        body: JSON.stringify({ title: "Longa", duration: 3_000_000_000 }),
      },
      account.cookie
    );
    assert.equal(song.status, 400);

    const show = await api(
      "/api/shows",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Festival",
          venue: "Arena",
          date: "2026-12-20",
          duration: 3_000_000_000,
        }),
      },
      account.cookie
    );
    assert.equal(show.status, 400);
  });
});

describe("limites de texto da música", () => {
  it("responde 400 quando título, artista, tom ou afinação passam do limite", async () => {
    const { cookie } = await registerAccount();

    const tooLong = [
      { title: "a".repeat(121) },
      { artist: "a".repeat(121) },
      { key: "a".repeat(21) },
      { tuning: "a".repeat(41) },
    ];

    for (const extra of tooLong) {
      const response = await api(
        "/api/songs",
        {
          method: "POST",
          body: JSON.stringify({ title: "Valida", ...extra }),
        },
        cookie
      );

      assert.equal(response.status, 400, Object.keys(extra)[0]);
    }

    const atLimit = await api(
      "/api/songs",
      {
        method: "POST",
        body: JSON.stringify({ title: "Valida", tuning: "a".repeat(40) }),
      },
      cookie
    );

    assert.equal(atLimit.status, 201);
  });
});

describe("POST /api/setlists/:id/songs", () => {
  it("recusa a mesma música duas vezes na mesma setlist", async () => {
    const { cookie, user } = await registerAccount();

    const song = await api<{ id: number }>(
      "/api/songs",
      {
        method: "POST",
        body: JSON.stringify({
          title: "Música repetida",
        }),
      },
      cookie
    );

    assert.equal(song.status, 201);

    const setlist = await prisma.setlist.create({
      data: { name: "Setlist de teste", bandId: user.bandId },
    });

    const first = await api(
      `/api/setlists/${setlist.id}/songs`,
      {
        method: "POST",
        body: JSON.stringify({ songId: song.body.id }),
      },
      cookie
    );

    assert.equal(first.status, 201);

    const second = await api<{ error: string }>(
      `/api/setlists/${setlist.id}/songs`,
      {
        method: "POST",
        body: JSON.stringify({ songId: song.body.id }),
      },
      cookie
    );

    assert.equal(second.status, 409);
    assert.equal(second.body.error, "Música já está na setlist.");
  });
});

describe("PUT /api/setlists/:id/reorder", () => {
  async function createSetlistWithThreeSongs() {
    const { cookie, user } = await registerAccount();

    const setlist = await prisma.setlist.create({
      data: { name: "Setlist", bandId: user.bandId },
    });

    const items: Array<{ id: number }> = [];

    for (const title of ["Primeira", "Segunda", "Terceira"]) {
      const song = await prisma.song.create({
        data: { title, bandId: user.bandId },
      });

      const response = await api<{ id: number }>(
        `/api/setlists/${setlist.id}/songs`,
        {
          method: "POST",
          body: JSON.stringify({ songId: song.id }),
        },
        cookie
      );

      items.push(response.body);
    }

    return { cookie, setlist, items };
  }

  it("reordena usando itemIds", async () => {
    const { cookie, setlist, items } =
      await createSetlistWithThreeSongs();
    const reversed = [...items].reverse().map((item) => item.id);

    const response = await api<Array<{ id: number }>>(
      `/api/setlists/${setlist.id}/reorder`,
      {
        method: "PUT",
        body: JSON.stringify({ itemIds: reversed }),
      },
      cookie
    );

    assert.equal(response.status, 200);
    assert.deepEqual(
      response.body.map((item) => item.id),
      reversed
    );
  });

  it("mantém songIds como alias legado", async () => {
    const { cookie, setlist, items } =
      await createSetlistWithThreeSongs();
    const reversed = [...items].reverse().map((item) => item.id);

    const response = await api<Array<{ id: number }>>(
      `/api/setlists/${setlist.id}/reorder`,
      {
        method: "PUT",
        body: JSON.stringify({ songIds: reversed }),
      },
      cookie
    );

    assert.equal(response.status, 200);
    assert.deepEqual(
      response.body.map((item) => item.id),
      reversed
    );
  });
});

describe("duração do show", () => {
  it("responde 400 para duração zero, negativa ou com casas decimais", async () => {
    const { cookie } = await registerAccount();

    for (const duration of [0, -30, 1.5]) {
      const response = await api(
        "/api/shows",
        {
          method: "POST",
          body: JSON.stringify({
            name: "Festival",
            venue: "Arena",
            date: "2026-12-20",
            duration,
          }),
        },
        cookie
      );

      assert.equal(response.status, 400, `duração ${duration}`);
    }
  });
});

describe("GET /api/setlists/:id/duration", () => {
  it("soma a duração das músicas e formata como HH:MM:SS", async () => {
    const { cookie, user } = await registerAccount();

    const setlist = await prisma.setlist.create({
      data: { name: "Set de teste", bandId: user.bandId },
    });

    // 3725s = 1h02m05s; a música sem duração não entra na soma
    const durations = [3600, 125, null];

    for (const [index, duration] of durations.entries()) {
      const song = await prisma.song.create({
        data: { title: `Faixa ${index + 1}`, duration, bandId: user.bandId },
      });

      await prisma.setlistSong.create({
        data: { setlistId: setlist.id, songId: song.id, position: index + 1 },
      });
    }

    const response = await api<{
      totalSongs: number;
      totalSeconds: number;
      formattedDuration: string;
    }>(`/api/setlists/${setlist.id}/duration`, undefined, cookie);

    assert.equal(response.status, 200);
    assert.equal(response.body.totalSongs, 3);
    assert.equal(response.body.totalSeconds, 3725);
    assert.equal(response.body.formattedDuration, "01:02:05");
  });

  it("responde 404 quando a setlist é de outra conta", async () => {
    const owner = await registerAccount();
    const intruder = await registerAccount();

    const setlist = await prisma.setlist.create({
      data: { name: "Privada", bandId: owner.user.bandId },
    });

    const response = await api(
      `/api/setlists/${setlist.id}/duration`,
      undefined,
      intruder.cookie
    );

    assert.equal(response.status, 404);
  });
});

describe("POST /api/shows", () => {
  it("responde 400 sem nome, sem local ou com data inválida", async () => {
    const { cookie } = await registerAccount();

    const invalidBodies = [
      { name: "  ", venue: "Arena", date: "2026-12-20" },
      { name: "Festival", venue: "", date: "2026-12-20" },
      { name: "Festival", venue: "Arena", date: "não é data" },
      { name: "Festival", venue: "Arena" },
    ];

    for (const body of invalidBodies) {
      const response = await api(
        "/api/shows",
        { method: "POST", body: JSON.stringify(body) },
        cookie
      );

      assert.equal(response.status, 400, JSON.stringify(body));
    }
  });

  it("remove espaços extras e usa o status padrão", async () => {
    const { cookie } = await registerAccount();

    const response = await api<{ name: string; venue: string; status: string }>(
      "/api/shows",
      {
        method: "POST",
        body: JSON.stringify({
          name: "  Festival  ",
          venue: " Arena ",
          date: "2026-12-20",
        }),
      },
      cookie
    );

    assert.equal(response.status, 201);
    assert.equal(response.body.name, "Festival");
    assert.equal(response.body.venue, "Arena");
    assert.equal(response.body.status, "Planejado");
  });

  it("responde 400 quando nome, local, cidade, horários, status ou observações passam do limite", async () => {
    const { cookie } = await registerAccount();
    const valid = { name: "Festival", venue: "Arena", date: "2026-12-20" };

    const tooLong = [
      { name: "a".repeat(121) },
      { venue: "a".repeat(121) },
      { city: "a".repeat(81) },
      { notes: "a".repeat(2001) },
      { showTime: "a".repeat(41) },
      { loadIn: "a".repeat(41) },
      { soundcheck: "a".repeat(41) },
      { status: "a".repeat(41) },
    ];

    for (const extra of tooLong) {
      const body = { ...valid, ...extra };
      const response = await api(
        "/api/shows",
        { method: "POST", body: JSON.stringify(body) },
        cookie
      );

      assert.equal(response.status, 400, Object.keys(extra)[0]);
    }

    const atLimit = await api(
      "/api/shows",
      {
        method: "POST",
        body: JSON.stringify({ ...valid, name: "a".repeat(120) }),
      },
      cookie
    );

    assert.equal(atLimit.status, 201);
  });
});

describe("POST /api/setlists", () => {
  it("responde 400 quando o nome está vazio ou não é texto", async () => {
    const { cookie } = await registerAccount();

    for (const name of ["", "   ", 42, null]) {
      const response = await api(
        "/api/setlists",
        { method: "POST", body: JSON.stringify({ name }) },
        cookie
      );

      assert.equal(response.status, 400, `nome ${JSON.stringify(name)}`);
    }
  });

  it("responde 400 quando o nome passa de 200 caracteres", async () => {
    const { cookie } = await registerAccount();

    const response = await api(
      "/api/setlists",
      { method: "POST", body: JSON.stringify({ name: "a".repeat(201) }) },
      cookie
    );

    assert.equal(response.status, 400);
  });

  it("responde 404 quando o show é de outra conta", async () => {
    const owner = await registerAccount();
    const other = await registerAccount();

    const show = await api<{ id: number }>(
      "/api/shows",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Festival",
          venue: "Arena",
          date: "2026-12-20",
        }),
      },
      owner.cookie
    );

    assert.equal(show.status, 201);

    const response = await api(
      "/api/setlists",
      {
        method: "POST",
        body: JSON.stringify({ name: "Setlist", showId: show.body.id }),
      },
      other.cookie
    );

    assert.equal(response.status, 404);
  });
});

describe("PUT /api/shows/:id", () => {
  it("atualiza só os campos enviados e preserva loadIn/soundcheck", async () => {
    const { cookie } = await registerAccount();

    const created = await api<{ id: number }>(
      "/api/shows",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Show original",
          venue: "Palco A",
          city: "São Paulo",
          date: "2026-12-01T20:00:00.000Z",
          loadIn: "16:00",
          soundcheck: "18:00",
          duration: 90,
        }),
      },
      cookie
    );

    assert.equal(created.status, 201);

    const updated = await api<{
      name: string;
      venue: string;
      loadIn: string | null;
      soundcheck: string | null;
      duration: number | null;
    }>(
      `/api/shows/${created.body.id}`,
      {
        method: "PUT",
        body: JSON.stringify({ venue: "Palco B" }),
      },
      cookie
    );

    assert.equal(updated.status, 200);
    assert.equal(updated.body.venue, "Palco B");
    assert.equal(updated.body.name, "Show original");
    assert.equal(updated.body.loadIn, "16:00");
    assert.equal(updated.body.soundcheck, "18:00");
    assert.equal(updated.body.duration, 90);
  });

  it("responde 400 quando o texto passa do limite e não altera o show", async () => {
    const { cookie } = await registerAccount();

    const created = await api<{ id: number }>(
      "/api/shows",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Show original",
          venue: "Palco A",
          date: "2026-12-01T20:00:00.000Z",
        }),
      },
      cookie
    );

    const response = await api(
      `/api/shows/${created.body.id}`,
      { method: "PUT", body: JSON.stringify({ notes: "a".repeat(2001) }) },
      cookie
    );

    assert.equal(response.status, 400);

    const shows = await api<{ id: number; notes: string | null }[]>(
      "/api/shows",
      {},
      cookie
    );
    const show = shows.body.find((item) => item.id === created.body.id);

    assert.equal(show?.notes, null);
  });
});

describe("escopo por conta", () => {
  it("não permite excluir música de outra conta", async () => {
    const owner = await registerAccount();
    const intruder = await registerAccount();

    const song = await prisma.song.create({
      data: { title: "Protegida", bandId: owner.user.bandId },
    });

    const response = await api<{ error: string }>(
      `/api/songs/${song.id}`,
      { method: "DELETE" },
      intruder.cookie
    );

    assert.equal(response.status, 404);

    const stillExists = await prisma.song.findUnique({
      where: { id: song.id },
    });

    assert.ok(stillExists);
  });

  it("exclui a música quando a conta é dona", async () => {
    const owner = await registerAccount();

    const song = await prisma.song.create({
      data: { title: "Descartável", bandId: owner.user.bandId },
    });

    const response = await api(
      `/api/songs/${song.id}`,
      { method: "DELETE" },
      owner.cookie
    );

    assert.equal(response.status, 204);

    const deleted = await prisma.song.findUnique({
      where: { id: song.id },
    });

    assert.equal(deleted, null);
  });
});

describe("PUT /api/songs/:id", () => {
  it("responde 400 para título vazio e status inválido, sem alterar a música", async () => {
    const { cookie, user } = await registerAccount();

    const song = await prisma.song.create({
      data: { title: "Original", bandId: user.bandId },
    });

    const attempts = [{ title: "   " }, { status: "Qualquer coisa" }];

    for (const body of attempts) {
      const response = await api(
        `/api/songs/${song.id}`,
        { method: "PUT", body: JSON.stringify(body) },
        cookie
      );

      assert.equal(response.status, 400, JSON.stringify(body));
    }

    const unchanged = await prisma.song.findUnique({
      where: { id: song.id },
    });

    assert.equal(unchanged?.title, "Original");
  });

  it("responde 404 quando a música é de outra conta", async () => {
    const owner = await registerAccount();
    const intruder = await registerAccount();

    const song = await prisma.song.create({
      data: { title: "Da outra banda", bandId: owner.user.bandId },
    });

    const response = await api(
      `/api/songs/${song.id}`,
      { method: "PUT", body: JSON.stringify({ title: "Invadida" }) },
      intruder.cookie
    );

    assert.equal(response.status, 404);

    const unchanged = await prisma.song.findUnique({
      where: { id: song.id },
    });

    assert.equal(unchanged?.title, "Da outra banda");
  });
});

describe("ids fora do limite do banco", () => {
  it("responde 400 em vez de 500", async () => {
    const owner = await registerAccount();
    const big = 9999999999;

    const attempts: [string, RequestInit][] = [
      [`/api/songs/${big}`, { method: "DELETE" }],
      [`/api/shows/${big}`, { method: "PUT", body: "{}" }],
      [`/api/setlists/${big}/duration`, { method: "GET" }],
      [`/api/setlists/${big}/songs/1`, { method: "DELETE" }],
      [
        "/api/setlists/1/songs",
        { method: "POST", body: JSON.stringify({ songId: big }) },
      ],
      [
        "/api/setlists",
        { method: "POST", body: JSON.stringify({ name: "x", showId: big }) },
      ],
    ];

    for (const [route, init] of attempts) {
      const response = await api(route, init, owner.cookie);

      assert.equal(response.status, 400, `${init.method} ${route}`);
    }
  });
});

function send(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}

describe("exclusão de show", () => {
  it("apaga o show e a setlist, mas mantém músicas e arquivos", async () => {
    const { cookie, user } = await registerAccount();
    const { bandId } = user;
    const show = await prisma.show.create({
      data: { name: "Show", venue: "Bar", date: new Date(), bandId },
    });
    const song = await prisma.song.create({ data: { title: "A", bandId } });
    const setlist = await prisma.setlist.create({
      data: {
        name: "Set",
        bandId,
        showId: show.id,
        songs: { create: { songId: song.id, position: 1 } },
      },
    });
    const file = await prisma.technicalFile.create({
      data: { name: "Rider", category: "Outro", bandId, showId: show.id },
    });

    const response = await api(
      `/api/shows/${show.id}`,
      { method: "DELETE" },
      cookie
    );

    assert.equal(response.status, 204);
    assert.equal(await prisma.show.count({ where: { id: show.id } }), 0);
    assert.equal(await prisma.setlist.count({ where: { id: setlist.id } }), 0);
    assert.equal(await prisma.song.count({ where: { id: song.id } }), 1);

    const kept = await prisma.technicalFile.findUnique({
      where: { id: file.id },
    });
    assert.equal(kept?.showId, null);
  });

  it("responde 404 quando o show é de outra conta", async () => {
    const owner = await registerAccount();
    const intruder = await registerAccount();
    const show = await prisma.show.create({
      data: {
        name: "Show",
        venue: "Bar",
        date: new Date(),
        bandId: owner.user.bandId,
      },
    });

    const response = await api(
      `/api/shows/${show.id}`,
      { method: "DELETE" },
      intruder.cookie
    );

    assert.equal(response.status, 404);
    assert.equal(await prisma.show.count({ where: { id: show.id } }), 1);
  });
});

describe("integrantes", () => {
  it("cria, edita, lista e exclui", async () => {
    const { cookie } = await registerAccount();
    const created = await api<{ id: number; status: string }>(
      "/api/members",
      send("POST", { name: " Ana ", role: "Baixo", email: "" }),
      cookie
    );

    assert.equal(created.status, 201);
    assert.equal(created.body.status, "Ativo");

    const updated = await api<{ name: string; status: string }>(
      `/api/members/${created.body.id}`,
      send("PUT", { name: "Ana", role: "Voz", status: "Convidado" }),
      cookie
    );
    assert.equal(updated.body.status, "Convidado");

    const list = await api<{ name: string }[]>("/api/members", {}, cookie);
    assert.deepEqual(
      list.body.map((member) => member.name).slice(1),
      ["Ana"]
    );

    const removed = await api(
      `/api/members/${created.body.id}`,
      { method: "DELETE" },
      cookie
    );
    assert.equal(removed.status, 204);
  });

  it("não deixa excluir o integrante que é a própria conta", async () => {
    const { cookie, user } = await registerAccount();
    const own = await prisma.bandMember.findFirstOrThrow({
      where: { userId: user.id },
    });

    const response = await api(
      `/api/members/${own.id}`,
      { method: "DELETE" },
      cookie
    );

    assert.equal(response.status, 409);
  });

  it("valida os campos", async () => {
    const { cookie } = await registerAccount();

    for (const body of [
      { role: "Voz" },
      { name: "Ana" },
      { name: "Ana", role: "Voz", status: "Outro" },
      { name: "a".repeat(81), role: "Voz" },
      { name: "Ana", role: "Voz", phone: 123 },
    ]) {
      const response = await api("/api/members", send("POST", body), cookie);
      assert.equal(response.status, 400, JSON.stringify(body));
    }
  });
});

describe("equipamentos e checklist", () => {
  it("salva o checklist e limpa o responsável removido", async () => {
    const { cookie, user } = await registerAccount();
    const { bandId } = user;
    const member = await prisma.bandMember.create({
      data: { name: "Ana", role: "Baixo", bandId },
    });
    const show = await prisma.show.create({
      data: { name: "Show", venue: "Bar", date: new Date(), bandId },
    });
    const item = await api<{ id: number; responsibleId: number | null }>(
      "/api/equipment",
      send("POST", {
        name: "Ampli",
        category: "Backline",
        quantity: 2,
        responsibleId: member.id,
      }),
      cookie
    );

    assert.equal(item.status, 201);
    assert.equal(item.body.responsibleId, member.id);

    const route = `/api/shows/${show.id}/checklist`;
    const saved = await api(
      route,
      send("PUT", { equipmentIds: [item.body.id, item.body.id] }),
      cookie
    );
    assert.equal(saved.status, 200);

    const loaded = await api<{ equipmentIds: number[] }>(route, {}, cookie);
    assert.deepEqual(loaded.body.equipmentIds, [item.body.id]);

    await api(`/api/members/${member.id}`, { method: "DELETE" }, cookie);
    const list = await api<{ responsibleId: number | null }[]>(
      "/api/equipment",
      {},
      cookie
    );
    assert.equal(list.body[0].responsibleId, null);

    await api(
      `/api/equipment/${item.body.id}`,
      { method: "DELETE" },
      cookie
    );
    const after = await api<{ equipmentIds: number[] }>(route, {}, cookie);
    assert.deepEqual(after.body.equipmentIds, []);
  });

  it("recusa quantidade inválida e dados de outra conta", async () => {
    const owner = await registerAccount();
    const intruder = await registerAccount();
    const base = { name: "Ampli", category: "Backline" };
    const foreign = await prisma.equipment.create({
      data: { ...base, bandId: owner.user.bandId },
    });
    const foreignMember = await prisma.bandMember.findFirstOrThrow({
      where: { userId: owner.user.id },
    });
    const ownShow = await prisma.show.create({
      data: {
        name: "Show",
        venue: "Bar",
        date: new Date(),
        bandId: intruder.user.bandId,
      },
    });

    const attempts: [string, RequestInit, number][] = [
      ["/api/equipment", send("POST", { ...base, quantity: 0 }), 400],
      ["/api/equipment", send("POST", { ...base, quantity: 1.5 }), 400],
      [
        "/api/equipment",
        send("POST", { ...base, responsibleId: foreignMember.id }),
        404,
      ],
      [`/api/equipment/${foreign.id}`, send("PUT", base), 404],
      [`/api/equipment/${foreign.id}`, { method: "DELETE" }, 404],
      [
        `/api/shows/${ownShow.id}/checklist`,
        send("PUT", { equipmentIds: [foreign.id] }),
        404,
      ],
    ];

    for (const [route, init, status] of attempts) {
      const response = await api(route, init, intruder.cookie);
      assert.equal(response.status, status, `${init.method} ${route}`);
    }
  });
});

describe("arquivos técnicos", () => {
  async function upload(id: number, content: Uint8Array, cookie: string) {
    return fetch(
      `${baseUrl}/api/technical-files/${id}/content?fileName=${encodeURIComponent("mapa de palco ção.pdf")}`,
      {
        method: "PUT",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/octet-stream",
        },
        body: new Blob([content.slice()]),
      }
    );
  }

  it("guarda o conteúdo e devolve os mesmos bytes no download", async () => {
    const owner = await registerAccount();
    const intruder = await registerAccount();
    const created = await api<{ id: number }>(
      "/api/technical-files",
      send("POST", { name: "Mapa", category: "Stage Plot" }),
      owner.cookie
    );
    assert.equal(created.status, 201);

    const bytes = new Uint8Array([0, 255, 13, 10, 37, 80, 68, 70]);
    const uploaded = await upload(created.body.id, bytes, owner.cookie);
    const saved = (await uploaded.json()) as Record<string, unknown>;

    assert.equal(uploaded.status, 200);
    assert.equal(saved.fileName, "mapa de palco ção.pdf");
    assert.equal(saved.size, bytes.length);
    assert.ok(!("content" in saved));

    const route = `${baseUrl}/api/technical-files/${created.body.id}/content`;
    const download = await fetch(route, {
      headers: { Cookie: owner.cookie },
    });
    assert.deepEqual(new Uint8Array(await download.arrayBuffer()), bytes);
    assert.match(
      download.headers.get("content-disposition") ?? "",
      /^attachment;.*filename\*=UTF-8''mapa%20de%20palco%20%C3%A7%C3%A3o\.pdf$/
    );

    const denied = await fetch(route, {
      headers: { Cookie: intruder.cookie },
    });
    assert.equal(denied.status, 404);
    assert.equal(
      (await upload(created.body.id, bytes, intruder.cookie)).status,
      404
    );
  });

  it("recusa arquivo vazio e acima de 10 MB", async () => {
    const { cookie } = await registerAccount();
    const created = await api<{ id: number }>(
      "/api/technical-files",
      send("POST", { name: "Mapa", category: "Stage Plot" }),
      cookie
    );

    const empty = await upload(created.body.id, new Uint8Array(), cookie);
    assert.equal(empty.status, 400);

    const big = await upload(
      created.body.id,
      new Uint8Array(10 * 1024 * 1024 + 1),
      cookie
    );
    assert.equal(big.status, 413);
  });
});

describe("dados do workspace na conta", () => {
  it("entram na exportação e somem com a exclusão da conta", async () => {
    const { cookie, user } = await registerAccount();
    const { bandId } = user;
    await prisma.equipment.create({
      data: { name: "Ampli", category: "Backline", bandId },
    });
    await prisma.technicalFile.create({
      data: { name: "Rider", category: "Outro", bandId },
    });

    const exported = await api<{
      content: Record<string, unknown[]>;
    }>("/api/auth/me/export", {}, cookie);
    assert.equal(exported.body.content.members.length, 1);
    assert.equal(exported.body.content.equipment.length, 1);
    assert.equal(exported.body.content.technicalFiles.length, 1);

    const removed = await api(
      "/api/auth/me",
      send("DELETE", {
        confirmation: "EXCLUIR",
        email: user.email,
        password: "senhaSegura123",
      }),
      cookie
    );
    assert.equal(removed.status, 204);
    assert.equal(await prisma.band.count({ where: { id: bandId } }), 0);
    assert.equal(await prisma.technicalFile.count({ where: { bandId } }), 0);
  });
});

describe("SMTP_URL", () => {
  const login = "abc123@smtp-brevo.com";
  const host = "smtp-relay.brevo.com";

  it("aceita a chave colada do jeito que veio, com símbolos", () => {
    for (const pass of ["xsmtpsib-a1-B2", "a/b", "a#b", "a?b", "a%b", "a@b:c", "a+b="]) {
      for (const value of [
        `smtp://${login}:${pass}@${host}:2525`,
        `  "smtp://${login}:${pass}@${host}:2525"\n`,
        `SMTP_URL=smtp://${login}:${pass}@${host}:2525`,
      ]) {
        assert.deepEqual(parseSmtpUrl(value), {
          host,
          port: 2525,
          secure: false,
          auth: { user: login, pass },
        });
      }
    }
  });

  it("continua aceitando valores codificados e servidor sem senha", () => {
    assert.deepEqual(parseSmtpUrl("smtps://eu%40x.com:a%2Fb@smtp.x.com"), {
      host: "smtp.x.com",
      port: 465,
      secure: true,
      auth: { user: "eu@x.com", pass: "a/b" },
    });
    assert.deepEqual(parseSmtpUrl("smtp://127.0.0.1:1025"), {
      host: "127.0.0.1",
      port: 1025,
      secure: false,
    });
  });

  it("recusa o que não é endereço SMTP", () => {
    for (const value of ["", "xsmtpsib-abc", `${login}:chave@${host}:2525`, `smtp://${host}:chave`]) {
      assert.equal(parseSmtpUrl(value), null);
    }
  });
});

describe("e-mails da conta", () => {
  const verifyLink = /(\/api\/auth\/verify-email\?token=[\w-]+)/;

  it("confirma o e-mail pelo link do cadastro, uma vez só", async () => {
    const { cookie, user } = await registerAccount();
    const link = await waitForMail(user.email, verifyLink);

    const first = await fetch(baseUrl + link, { redirect: "manual" });
    assert.match(first.headers.get("location") ?? "", /email_verified=1/);

    const again = await fetch(baseUrl + link, { redirect: "manual" });
    assert.match(again.headers.get("location") ?? "", /email_error=1/);

    const resend = await api(
      "/api/auth/me/verification-email",
      send("POST", {}),
      cookie
    );
    assert.equal(resend.status, 409);
  });

  it("redefine a senha pelo link recebido", async () => {
    const { user } = await registerAccount();
    const forgot = await api(
      "/api/auth/forgot-password",
      send("POST", { email: user.email })
    );
    assert.equal(forgot.status, 202);

    const token = await waitForMail(user.email, /reset_token=([\w-]+)/);
    const reset = await api(
      "/api/auth/reset-password",
      send("POST", { token, newPassword: "outraSenha456" })
    );
    assert.ok(reset.status < 300);

    const login = (password: string) =>
      api("/api/auth/login", send("POST", { email: user.email, password, acceptedTerms: true, acceptedPrivacy: true }));
    assert.equal((await login("outraSenha456")).status, 200);
    assert.equal((await login("senhaSegura123")).status, 401);
  });

  it("reenvia a confirmação, avisa se falhar e limita os pedidos", async () => {
    const { cookie, user } = await registerAccount();
    await waitForMail(user.email, verifyLink);
    inbox.length = 0;

    const resend = () =>
      api("/api/auth/me/verification-email", send("POST", {}), cookie);

    assert.equal((await resend()).status, 202);
    await waitForMail(user.email, verifyLink);

    rejectMail = true;
    try {
      assert.equal((await resend()).status, 503);
    } finally {
      rejectMail = false;
    }

    assert.equal((await resend()).status, 202);
    assert.equal((await resend()).status, 429);
  });
});
