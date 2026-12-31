import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { normalizeSearch } from "./text.ts";

describe("normalizeSearch", () => {
  it("tira os acentos para a busca achar com ou sem eles", () => {
    assert.equal(normalizeSearch("Coração"), "coracao");
    assert.equal(normalizeSearch("Ação"), normalizeSearch("acao"));
  });

  it("ignora maiúsculas e minúsculas", () => {
    assert.equal(normalizeSearch("ROCK Nacional"), "rock nacional");
  });

  it("mantém espaços e números como estão", () => {
    assert.equal(normalizeSearch("Show 2026 – Sala B"), "show 2026 – sala b");
  });

  it("aceita texto vazio", () => {
    assert.equal(normalizeSearch(""), "");
  });
});
