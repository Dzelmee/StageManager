import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import {
  cacheShows,
  getCachedShows,
  getStagePosition,
  saveStagePosition,
} from "./storage.ts";

// localStorage mínimo, já que os testes rodam no Node
const data = new Map<string, string>();

Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
  },
  configurable: true,
});

beforeEach(() => data.clear());

describe("getStagePosition", () => {
  it("começa na primeira música quando nada foi salvo", () => {
    assert.equal(getStagePosition(1), 0);
  });

  it("devolve a posição salva do show", () => {
    saveStagePosition(7, 4);
    assert.equal(getStagePosition(7), 4);
    assert.equal(getStagePosition(8), 0);
  });

  it("ignora valor negativo, decimal ou que não é número", () => {
    for (const bad of [-1, 1.5, "3", null]) {
      data.set("stagemanager-stage-position-2", JSON.stringify(bad));
      assert.equal(getStagePosition(2), 0);
    }
  });

  it("ignora JSON corrompido", () => {
    data.set("stagemanager-stage-position-2", "{quebrado");
    assert.equal(getStagePosition(2), 0);
  });
});

describe("getCachedShows", () => {
  it("devolve null quando não há cópia da banda", () => {
    assert.equal(getCachedShows(1), null);
  });

  it("guarda uma cópia por banda", () => {
    cacheShows(1, [{ id: 10 }] as never);
    assert.deepEqual(getCachedShows(1), [{ id: 10 }]);
    assert.equal(getCachedShows(2), null);
  });

  it("devolve null quando o valor salvo não é uma lista", () => {
    data.set("stagemanager-stage-shows-1", JSON.stringify({ id: 1 }));
    assert.equal(getCachedShows(1), null);
  });
});
