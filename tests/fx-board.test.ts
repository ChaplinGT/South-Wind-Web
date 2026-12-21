import { afterEach, describe, expect, it } from "vitest";
import { formatBs, formatBusinessDate, formatPct, lastBusinessDays, percentChange, type FxReading } from "@/lib/fx-board";
import { fxIngestAuth } from "@/lib/fx-ingest";

const history: Array<[string, number, number, number, number, number]> = [
  ["2026-11-22", 11.75, 12.0, 11.98, 12.08, 11.96],
  ["2026-11-23", 11.75, 12.02, 11.98, 12.06, 11.97],
  ["2026-11-24", 11.78, 11.99, 11.94, 12.1, 11.93],
  ["2026-11-25", 11.83, 12.04, 11.99, 12.18, 11.96],
  ["2026-11-26", 11.86, 12.05, 12.01, 12.1, 11.99],
  ["2026-11-27", 11.85, 12.08, 12.05, 12.14, 12.04],
  ["2026-11-30", 11.9, 12.05, 12.0, 12.12, 11.98],
  ["2026-12-01", 11.91, 12.04, 12.01, 12.09, 11.98],
];

function reading(row: (typeof history)[number]): FxReading {
  const [fecha, tco, binanceCompra, binanceVenta, okxCompra, okxVenta] = row;
  return {
    fecha: new Date(`${fecha}T00:00:00.000Z`),
    tco,
    binanceCompra,
    binanceVenta,
    okxCompra,
    okxVenta,
    createdAt: new Date(`${fecha}T12:00:00.000Z`),
  };
}

describe("tablero de tipo de cambio", () => {
  const rows = history.map(reading);

  it("toma los últimos 5 días hábiles y salta el fin de semana", () => {
    const days = lastBusinessDays(rows, 5);
    expect(days.map((item) => item.row.fecha.toISOString().slice(0, 10))).toEqual([
      "2026-12-01",
      "2026-11-30",
      "2026-11-27",
      "2026-11-26",
      "2026-11-25",
    ]);
    expect(days[1].previousBusiness?.fecha.toISOString().slice(0, 10)).toBe("2026-11-27");
  });

  it("formatea el TCO y la variación en bolivianos", () => {
    expect(formatBusinessDate(new Date("2026-12-01T00:00:00.000Z"))).toBe("Martes 01/12");
    expect(formatBs(11.91)).toBe("11,91");
    expect(formatPct(percentChange(11.91, 11.9))).toBe("+0,08%");
    expect(formatPct(percentChange(12.04, 12.05))).toBe("-0,08%");
    expect(formatPct(percentChange(12.04, 11.91))).toBe("+1,09%");
    expect(formatPct(null)).toBe("—");
  });
});

describe("ingreso de cotizaciones", () => {
  const previous = process.env.FX_INGEST_TOKEN;

  afterEach(() => {
    if (previous === undefined) delete process.env.FX_INGEST_TOKEN;
    else process.env.FX_INGEST_TOKEN = previous;
  });

  it("responde no habilitado cuando falta el token", () => {
    delete process.env.FX_INGEST_TOKEN;
    expect(fxIngestAuth("Bearer algo")).toBe("unset");
  });

  it("acepta solo el bearer configurado", () => {
    process.env.FX_INGEST_TOKEN = "token-de-prueba";
    expect(fxIngestAuth("Bearer token-de-prueba")).toBe("ok");
    expect(fxIngestAuth("Bearer otro")).toBe("rejected");
    expect(fxIngestAuth(null)).toBe("rejected");
  });
});
