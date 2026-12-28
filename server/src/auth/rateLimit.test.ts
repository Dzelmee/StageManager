import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Request, Response } from "express";

import { createRateLimit, resetRateLimits } from "./rateLimit";

function fakeResponse() {
  const sent = { status: 0, body: undefined as unknown, headers: {} as Record<string, string> };
  const response = {
    setHeader(name: string, value: string) {
      sent.headers[name] = value;
    },
    status(code: number) {
      sent.status = code;
      return response;
    },
    json(body: unknown) {
      sent.body = body;
    },
  };

  return { response: response as unknown as Response, sent };
}

function call(limit: ReturnType<typeof createRateLimit>, ip: string) {
  const { response, sent } = fakeResponse();
  let passed = false;

  limit({ ip } as Request, response, () => {
    passed = true;
  });

  return { passed, sent };
}

describe("createRateLimit", () => {
  it("deixa passar até o máximo e bloqueia a próxima com 429", () => {
    const limit = createRateLimit({ windowMs: 60_000, max: 2, key: (r) => r.ip ?? "" });

    assert.equal(call(limit, "1.1.1.1").passed, true);
    assert.equal(call(limit, "1.1.1.1").passed, true);

    const blocked = call(limit, "1.1.1.1");

    assert.equal(blocked.passed, false);
    assert.equal(blocked.sent.status, 429);
    assert.ok(Number(blocked.sent.headers["Retry-After"]) > 0);
    resetRateLimits();
  });

  it("conta cada chave separadamente", () => {
    const limit = createRateLimit({ windowMs: 60_000, max: 1, key: (r) => r.ip ?? "" });

    assert.equal(call(limit, "1.1.1.1").passed, true);
    assert.equal(call(limit, "2.2.2.2").passed, true);
    assert.equal(call(limit, "1.1.1.1").passed, false);
    resetRateLimits();
  });

  it("usa a mensagem personalizada quando existe", () => {
    const limit = createRateLimit({
      windowMs: 60_000,
      max: 1,
      key: (r) => r.ip ?? "",
      message: "Calma aí.",
    });

    call(limit, "1.1.1.1");

    assert.deepEqual(call(limit, "1.1.1.1").sent.body, { error: "Calma aí." });
    resetRateLimits();
  });

  it("resetRateLimits libera quem estava bloqueado", () => {
    const limit = createRateLimit({ windowMs: 60_000, max: 1, key: (r) => r.ip ?? "" });

    call(limit, "1.1.1.1");
    assert.equal(call(limit, "1.1.1.1").passed, false);

    resetRateLimits();
    assert.equal(call(limit, "1.1.1.1").passed, true);
    resetRateLimits();
  });
});
