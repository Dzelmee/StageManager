import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  dateParts,
  formatBytes,
  formatDate,
  formatSeconds,
  formatTotal,
  daysUntil,
  todayIso,
} from "./format.ts";

describe("formatDate", () => {
  it("troca AAAA-MM-DD por DD/MM/AAAA", () => {
    assert.equal(formatDate("2026-03-07"), "07/03/2026");
  });

  it("ignora a hora quando vem um ISO completo", () => {
    assert.equal(formatDate("2026-03-07T21:30:00.000Z"), "07/03/2026");
  });

  it("devolve vazio para texto vazio e o próprio texto fora do padrão", () => {
    assert.equal(formatDate(""), "");
    assert.equal(formatDate("sem data"), "sem data");
  });
});

describe("dateParts", () => {
  it("deixa tudo vazio quando a data é inválida", () => {
    assert.deepEqual(dateParts("data quebrada"), {
      day: "",
      month: "",
      weekday: "",
      year: "",
    });
  });

  it("separa dia e ano de uma data válida", () => {
    const parts = dateParts("2026-03-07");
    assert.equal(parts.day, "07");
    assert.equal(parts.year, "2026");
  });
});

describe("formatSeconds", () => {
  it("mostra minutos e segundos com zero à esquerda", () => {
    assert.equal(formatSeconds(222), "3:42");
    assert.equal(formatSeconds(65), "1:05");
  });

  it("inclui as horas a partir de 3600 segundos", () => {
    assert.equal(formatSeconds(3725), "1:02:05");
  });

  it("trata negativo, NaN e Infinity como zero", () => {
    for (const value of [-10, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.equal(formatSeconds(value), "0:00");
    }
  });
});

describe("formatTotal", () => {
  it("usa só minutos abaixo de uma hora", () => {
    assert.equal(formatTotal(720), "12 min");
  });

  it("junta horas e minutos com zero à esquerda", () => {
    assert.equal(formatTotal(4 * 3600 + 3 * 60), "4h 03m");
  });

  it("trata valores inválidos como 0 min", () => {
    assert.equal(formatTotal(Number.NaN), "0 min");
    assert.equal(formatTotal(-60), "0 min");
  });
});

describe("formatBytes", () => {
  it("mostra KB abaixo de 1 MB, com mínimo de 1 KB", () => {
    assert.equal(formatBytes(1), "1 KB");
    assert.equal(formatBytes(2048), "2 KB");
  });

  it("mostra MB com vírgula decimal", () => {
    assert.equal(formatBytes(1.5 * 1024 * 1024), "1,5 MB");
  });

  it("trata NaN e Infinity como 0 KB", () => {
    assert.equal(formatBytes(Number.NaN), "0 KB");
    assert.equal(formatBytes(Number.POSITIVE_INFINITY), "0 KB");
  });
});

describe("todayIso", () => {
  it("devolve a data de hoje no formato AAAA-MM-DD", () => {
    assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("daysUntil", () => {
  it("dá zero para hoje", () => {
    assert.equal(daysUntil(todayIso()), 0);
  });

  it("conta os dias até uma data futura e passados como negativo", () => {
    const [year, month, day] = todayIso().split("-").map(Number);
    const shift = (days: number) =>
      new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);

    assert.equal(daysUntil(shift(1)), 1);
    assert.equal(daysUntil(shift(30)), 30);
    assert.equal(daysUntil(shift(-2)), -2);
  });

  it("devolve NaN para data inválida", () => {
    assert.ok(Number.isNaN(daysUntil("data quebrada")));
  });
});
