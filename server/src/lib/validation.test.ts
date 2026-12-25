import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MAX_INT, isValidId, optionalText } from "./validation";

describe("isValidId", () => {
  it("aceita inteiros positivos até o limite da coluna Int", () => {
    assert.equal(isValidId(1), true);
    assert.equal(isValidId(MAX_INT), true);
  });

  it("recusa zero, negativos, decimais e NaN", () => {
    for (const value of [0, -1, 1.5, Number.NaN]) {
      assert.equal(isValidId(value), false);
    }
  });

  it("recusa números acima do limite do banco", () => {
    assert.equal(isValidId(MAX_INT + 1), false);
  });

  it("recusa valores que não são número", () => {
    for (const value of ["1", null, undefined, true, []]) {
      assert.equal(isValidId(value), false);
    }
  });
});

describe("optionalText", () => {
  it("tira os espaços das pontas", () => {
    assert.equal(optionalText("  Mi bemol  "), "Mi bemol");
  });

  it("grava texto vazio ou só com espaços como null", () => {
    assert.equal(optionalText(""), null);
    assert.equal(optionalText("   "), null);
  });

  it("mantém null e undefined como null", () => {
    assert.equal(optionalText(null), null);
    assert.equal(optionalText(undefined), null);
  });
});
