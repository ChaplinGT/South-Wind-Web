import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { parseBcbTcoPage, spanishLongDateToIso } from "@/lib/bcb-tco";
import { cronAuth } from "@/lib/fx-ingest";
import { fxIngestSchema, fxWritePlan } from "@/lib/fx-upsert";

const page = readFileSync(new URL("./fixtures/bcb-tco-ultima-cotizacion.html", import.meta.url), "utf8");

describe("página del TCO del BCB", () => {
  it("lee el valor fechado y no la compra de un banco", () => {
    expect(spanishLongDateToIso("MARTES 1 DE DICIEMBRE DE 2026")).toBe("2026-12-01");
    expect(parseBcbTcoPage(page, "2026-12-01")).toEqual({ ok: true, fecha: "2026-12-01", tco: "11.9100" });
    expect(parseBcbTcoPage(page, "2026-11-30")).toEqual({ ok: true, fecha: "2026-11-30", tco: "11.9000" });
    expect(parseBcbTcoPage(page, "2026-11-27")).toEqual({ ok: true, fecha: "2026-11-27", tco: "11.8500" });
  });

  it("rechaza un valor fuera de rango y no usa la cotización de otro día", () => {
    const outOfRange = page.replace(
      "<tr><td>martes 1 de diciembre de 2026</td><td>11,91</td></tr>",
      "<tr><td>martes 1 de diciembre de 2026</td><td>40,00</td></tr>",
    );
    expect(parseBcbTcoPage(outOfRange, "2026-12-01").ok).toBe(false);
    expect(parseBcbTcoPage(page, "2026-12-02").ok).toBe(false);
    const mismatch = page.replace(
      "<tr><td>martes 1 de diciembre de 2026</td><td>11,91</td></tr>",
      "<tr><td>martes 1 de diciembre de 2026</td><td>11,80</td></tr>",
    );
    expect(parseBcbTcoPage(mismatch, "2026-12-01").ok).toBe(false);
  });

  it("usa la vigencia destacada cuando la serie diaria no trae el día", () => {
    const headline = `<div class="tco-public-value">Bs 11,91/$us</div><span class="tco-public-vigencia">VIGENCIA: MARTES 1 DE DICIEMBRE DE 2026</span>`;
    expect(parseBcbTcoPage(headline, "2026-12-01")).toEqual({ ok: true, fecha: "2026-12-01", tco: "11.9100" });
  });
});

describe("actualización parcial", () => {
  const stored = {
    tco: "11.9100",
    binanceCompra: "12.0400",
    binanceVenta: "12.0100",
    okxCompra: "12.0900",
    okxVenta: "11.9800",
  };

  it("solo escribe los campos enviados y deja el resto como está", () => {
    const parsed = fxIngestSchema.parse({ fecha: "2026-12-02", binanceCompra: "12,06", okxVenta: 11.99 });
    const plan = fxWritePlan(stored, parsed);
    expect(plan.update).toEqual({ binanceCompra: "12.0600", okxVenta: "11.9900" });
    expect(plan.merged).toEqual({ ...stored, binanceCompra: "12.0600", okxVenta: "11.9900" });
  });

  it("crea el día con vacíos en lo que no vino", () => {
    const parsed = fxIngestSchema.parse({ fecha: "2026-12-02", tco: "11.92" });
    expect(fxWritePlan(null, parsed).create).toEqual({
      tco: "11.9200",
      binanceCompra: null,
      binanceVenta: null,
      okxCompra: null,
      okxVenta: null,
    });
  });

  it("pide al menos un tipo de cambio", () => {
    expect(fxIngestSchema.safeParse({ fecha: "2026-12-02" }).success).toBe(false);
  });
});

describe("cron del BCB", () => {
  const previous = process.env.CRON_SECRET;

  afterEach(() => {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  });

  it("rechaza la llamada si no hay secreto", () => {
    delete process.env.CRON_SECRET;
    expect(cronAuth("Bearer algo")).toBe("rejected");
  });

  it("acepta solo el bearer configurado", () => {
    process.env.CRON_SECRET = "secreto-de-prueba";
    expect(cronAuth("Bearer secreto-de-prueba")).toBe("ok");
    expect(cronAuth("Bearer otro")).toBe("rejected");
    expect(cronAuth(null)).toBe("rejected");
  });
});
