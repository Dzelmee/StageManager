import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseHash } from "./route.ts";

describe("parseHash", () => {
  it("lê a página e o id do show", () => {
    assert.deepEqual(parseHash("#/setlists/12"), {
      page: "setlists",
      showId: 12,
    });
  });

  it("aceita a página sem id", () => {
    assert.deepEqual(parseHash("#/members"), { page: "members", showId: null });
  });

  it("cai no painel quando a página não existe ou o hash está vazio", () => {
    assert.equal(parseHash("#/nada").page, "dashboard");
    assert.equal(parseHash("").page, "dashboard");
  });

  it("ignora id inválido, zero, negativo, decimal e acima do limite do banco", () => {
    for (const id of ["abc", "0", "-3", "1.5", "2147483648"]) {
      assert.equal(parseHash(`#/checklist/${id}`).showId, null, id);
    }
  });
});
