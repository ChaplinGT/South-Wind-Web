import { describe, expect, it, vi } from "vitest";
import {
  BINANCE_LIVE_TIMEOUT_MS,
  BINANCE_P2P_SEARCH_URL,
  binanceLiveStatusLabel,
  binanceSearchPayload,
  fetchBinanceSide,
  fetchLiveBinanceQuote,
  representativeBinancePrice,
  representativeBinancePrices,
  resolveBinanceLiveQuote,
} from "@/lib/binance-p2p";
import { quoteSeedFromReading, quoteSeedWithBinance } from "@/lib/quick-quote";
import type { FxReading } from "@/lib/fx-board";

const reading: FxReading = {
  fecha: new Date("2026-12-01T00:00:00.000Z"),
  tco: 11.91,
  binanceCompra: 12.04,
  binanceVenta: 12.01,
  okxCompra: 12.09,
  okxVenta: 11.98,
  createdAt: new Date("2026-12-01T12:00:00.000Z"),
};

function ad(price: string, extra: Record<string, unknown> = {}) {
  return {
    privilegeType: extra.rowPrivilege ?? null,
    adv: {
      price,
      classify: extra.classify ?? "profession",
      privilegeType: extra.privilegeType ?? null,
    },
    advertiser: { userType: extra.userType ?? "merchant" },
  };
}

describe("Binance P2P en vivo", () => {
  it("arma la búsqueda USDT/BOB de compra y venta", () => {
    expect(binanceSearchPayload("BUY")).toMatchObject({ asset: "USDT", fiat: "BOB", tradeType: "BUY" });
    expect(binanceSearchPayload("SELL")).toMatchObject({ asset: "USDT", fiat: "BOB", tradeType: "SELL" });
    expect(BINANCE_P2P_SEARCH_URL).toContain("/bapi/c2c/v2/friendly/c2c/adv/search");
    expect(BINANCE_LIVE_TIMEOUT_MS).toBeGreaterThanOrEqual(4000);
    expect(BINANCE_LIVE_TIMEOUT_MS).toBeLessThanOrEqual(5000);
  });

  it("excluye promocionados, bloqueados y precios fuera de rango", () => {
    const prices = representativeBinancePrices({
      code: "000000",
      success: true,
      data: [
        ad("11.86"),
        ad("11.85"),
        ad("11.87"),
        ad("11.90", { privilegeType: "promo" }),
        ad("11.70", { rowPrivilege: "featured" }),
        ad("11.10", { classify: "block" }),
        ad("99.00"),
        ad("4.00"),
      ],
    });
    expect(prices).toEqual([11.86, 11.85, 11.87]);
  });

  it("prefiere comerciantes verificados cuando hay suficientes anuncios", () => {
    const prices = representativeBinancePrices({
      success: true,
      data: [
        ad("11.86", { userType: "merchant" }),
        ad("11.85", { userType: "merchant" }),
        ad("11.87", { userType: "merchant" }),
        ad("12.40", { userType: "user" }),
        ad("12.50", { userType: "user" }),
      ],
    });
    expect(prices).toEqual([11.86, 11.85, 11.87]);
  });

  it("usa el resto del mercado si hay pocos comerciantes", () => {
    const prices = representativeBinancePrices({
      success: true,
      data: [
        ad("11.81", { userType: "merchant" }),
        ad("11.82", { userType: "user", classify: "mass" }),
        ad("11.83", { userType: "user", classify: "mass" }),
      ],
    });
    expect(prices).toEqual([11.81, 11.82, 11.83]);
  });

  it("promedia cerca de la mediana y redondea a 4 decimales", () => {
    const price = representativeBinancePrice({
      success: true,
      data: [ad("11.86"), ad("11.86"), ad("11.85"), ad("12.40")],
    });
    expect(price).toBeCloseTo((11.86 + 11.86 + 11.85) / 3, 4);
  });

  it("si Binance falla usa el último valor guardado", () => {
    const saved = { binanceCompra: 12.04, binanceVenta: 12.01, savedAt: "2026-12-01T12:00:00.000Z" };
    const fallback = resolveBinanceLiveQuote({ binanceCompra: null, binanceVenta: null }, saved, new Date("2026-12-21T15:32:00.000Z"));
    expect(fallback).toEqual({
      binanceCompra: 12.04,
      binanceVenta: 12.01,
      source: "saved",
      at: "2026-12-01T12:00:00.000Z",
      savedAt: "2026-12-01T12:00:00.000Z",
    });
    expect(binanceLiveStatusLabel(fallback, false)).toMatch(/^Último guardado · /);
  });

  it("si solo llega una punta completa la otra con lo guardado", () => {
    const saved = { binanceCompra: 12.04, binanceVenta: 12.01, savedAt: "2026-12-01T12:00:00.000Z" };
    const mixed = resolveBinanceLiveQuote({ binanceCompra: 11.86, binanceVenta: null }, saved);
    expect(mixed.source).toBe("saved");
    expect(mixed.binanceCompra).toBe(11.86);
    expect(mixed.binanceVenta).toBe(12.01);
  });

  it("marca la lectura en vivo cuando llegan compra y venta", () => {
    const live = resolveBinanceLiveQuote(
      { binanceCompra: 11.86, binanceVenta: 11.81 },
      { binanceCompra: 12.04, binanceVenta: 12.01, savedAt: "2026-12-01T12:00:00.000Z" },
      new Date("2026-12-21T15:32:00.000Z"),
    );
    expect(live.source).toBe("live");
    expect(live.binanceCompra).toBe(11.86);
    expect(live.binanceVenta).toBe(11.81);
    expect(binanceLiveStatusLabel(live, false)).toMatch(/^Binance en vivo · /);
    expect(binanceLiveStatusLabel(live, true)).toBe("Consultando Binance…");
  });

  it("trata 451, timeout y cuerpo inválido como fallo de esa punta", async () => {
    const blocked = vi.fn(async () => new Response("blocked", { status: 451 }));
    expect(await fetchBinanceSide("BUY", blocked, 50)).toBeNull();

    const timeout = vi.fn(async () => {
      throw new DOMException("The operation was aborted.", "TimeoutError");
    });
    expect(await fetchBinanceSide("SELL", timeout, 50)).toBeNull();

    const invalid = vi.fn(async () => Response.json({ success: false, code: "000002", data: [] }));
    expect(await fetchBinanceSide("BUY", invalid, 50)).toBeNull();
  });

  it("pide compra y venta en paralelo y no guarda caché", async () => {
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { tradeType: string };
      expect(init?.cache).toBe("no-store");
      const price = body.tradeType === "BUY" ? "11.86" : "11.81";
      return Response.json({
        success: true,
        code: "000000",
        data: [ad(price), ad(price), ad(price)],
      });
    });
    await expect(fetchLiveBinanceQuote(fetcher, 50)).resolves.toEqual({
      binanceCompra: 11.86,
      binanceVenta: 11.81,
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("actualiza los atajos del cotizador sin meter la fuente en la semilla visible", () => {
    const seed = quoteSeedFromReading(reading, "Martes 01/12");
    const next = quoteSeedWithBinance(seed, 11.86, 11.81);
    expect(next.rate).toBe(11.86);
    expect(next.source).toBe("Binance compra");
    expect(next.presets.map((preset) => [preset.id, preset.rate])).toEqual([
      ["tco", 11.91],
      ["binance-compra", 11.86],
      ["binance-venta", 11.81],
    ]);
    expect(JSON.stringify(next)).not.toContain("en vivo");
    expect(JSON.stringify(next)).not.toContain("Último guardado");
  });
});
