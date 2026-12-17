import { describe, expect, it } from "vitest";
import type { FxReading } from "@/lib/fx-board";
import {
  DEFAULT_QUOTE_ADJUSTMENT,
  DEFAULT_QUOTE_RATE,
  buildClientQuote,
  finalRate,
  formatBobAmount,
  formatPercentInput,
  formatRate,
  formatRateInput,
  formatUsdAmount,
  parseDecimal,
  presentClientQuote,
  quoteAmounts,
  quoteSeedFromReading,
} from "@/lib/quick-quote";

const reading: FxReading = {
  fecha: new Date("2026-12-01T00:00:00.000Z"),
  tco: 11.91,
  binanceCompra: 12.04,
  binanceVenta: 12.01,
  okxCompra: 12.09,
  okxVenta: 11.98,
  createdAt: new Date("2026-12-01T12:00:00.000Z"),
};

describe("cotización rápida", () => {
  it("precarga Binance compra y deja TCO y Binance venta como atajos", () => {
    const seed = quoteSeedFromReading(reading, "Martes 01/12");
    expect(seed.rate).toBe(12.04);
    expect(seed.source).toBe("Binance compra");
    expect(seed.asOf).toBe("Martes 01/12");
    expect(seed.presets.map((preset) => preset.id)).toEqual(["tco", "binance-compra", "binance-venta"]);
    expect(JSON.stringify(seed)).not.toContain("okx");
    expect(JSON.stringify(seed)).not.toContain("OKX");
  });

  it("si no hay Binance compra usa el TCO", () => {
    const seed = quoteSeedFromReading({ ...reading, binanceCompra: null }, "Martes 01/12");
    expect(seed.rate).toBe(11.91);
    expect(seed.source).toBe("TCO BCB");
    expect(seed.presets.map((preset) => preset.id)).toEqual(["tco", "binance-venta"]);
  });

  it("sin Binance compra ni TCO parte de 12,16", () => {
    const seed = quoteSeedFromReading(null, null);
    expect(seed).toEqual({ rate: DEFAULT_QUOTE_RATE, source: "Referencia inicial", asOf: null, presets: [] });
    expect(DEFAULT_QUOTE_RATE).toBe(12.16);
    const onlySell = quoteSeedFromReading({ ...reading, tco: null, binanceCompra: null }, "Martes 01/12");
    expect(onlySell.rate).toBe(12.16);
    expect(onlySell.source).toBe("Referencia inicial");
    expect(onlySell.presets.map((preset) => preset.id)).toEqual(["binance-venta"]);
  });

  it("el ajuste inicial es +0,50 % sobre la base", () => {
    expect(DEFAULT_QUOTE_ADJUSTMENT).toBe(0.5);
    expect(formatPercentInput(DEFAULT_QUOTE_ADJUSTMENT)).toBe("0,50");
    const seed = quoteSeedFromReading(reading, "Martes 01/12");
    const presented = presentClientQuote({
      amount: 1814.38,
      side: "foreign",
      baseRate: seed.rate,
      adjustmentPercent: DEFAULT_QUOTE_ADJUSTMENT,
      currency: "usdc",
      direction: "bob-to-foreign",
      showRate: true,
      showNoFee: true,
    });
    expect(presented.finalRate).toBe(12.1);
    expect(presented.card.rateLine).toBe("1 USDC = 12,10 Bs");
    expect(JSON.stringify(presented.card)).not.toContain("0,50");
    expect(JSON.stringify(presented.card)).not.toContain("12,04");
  });

  it("convierte 1814.38 USDC a 12,16 en 22.062,86 Bs", () => {
    expect(quoteAmounts(1814.38, "foreign", 12.16)).toEqual({ usd: 1814.38, bob: 22062.86 });
    expect(quoteAmounts(22062.86, "bob", 12.16)).toEqual({ usd: 1814.38, bob: 22062.86 });
    expect(formatUsdAmount(1814.38)).toBe("$1,814.38");
    expect(formatBobAmount(22062.86)).toBe("22.062,86");
    expect(formatRate(12.16)).toBe("12,16");
  });

  it("aplica el ajuste y redondea el tipo de cambio a centavos", () => {
    expect(finalRate(12, 1)).toBe(12.12);
    expect(finalRate(12.16, 0)).toBe(12.16);
    expect(finalRate(12.16, 0.05)).toBe(12.17);
    expect(finalRate(12.16, 0.5)).toBe(12.22);
    expect(finalRate(11.91, 2.1)).toBe(12.16);
    expect(finalRate(12.16, -100)).toBeNull();
    expect(formatRate(12.1612)).toBe("12,1612");
    expect(formatRate(12.22)).toBe("12,22");
    expect(formatPercentInput(-0.5)).toBe("-0,50");
    expect(formatRateInput(11.91)).toBe("11,91");
    expect(parseDecimal(formatRateInput(11.91))).toBeCloseTo(11.91, 4);
  });

  it("lee montos con punto o coma", () => {
    expect(parseDecimal("1814.38")).toBe(1814.38);
    expect(parseDecimal("1814,38")).toBe(1814.38);
    expect(parseDecimal("1,814.38")).toBe(1814.38);
    expect(parseDecimal("1.814,38")).toBe(1814.38);
    expect(parseDecimal("22.062,86")).toBe(22062.86);
    expect(parseDecimal("12,16")).toBe(12.16);
    expect(parseDecimal("1.814")).toBe(1814);
    expect(parseDecimal("-1,5", true)).toBe(-1.5);
    expect(parseDecimal("-1")).toBeNull();
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
  });

  it("la tarjeta muestra el tipo final y nunca la base ni el ajuste", () => {
    const presented = presentClientQuote({
      amount: 1814.38,
      side: "foreign",
      baseRate: 10,
      adjustmentPercent: 21.6,
      currency: "usdc",
      direction: "bob-to-foreign",
      showRate: true,
      showNoFee: true,
    });
    expect(presented.finalRate).toBe(12.16);
    expect(presented.card.rateLine).toBe("1 USDC = 12,16 Bs");
    expect(presented.card.pay).toMatchObject({ kind: "bob", code: "Bs", minor: "BOB", amount: "22.062,86", suffix: "Bs" });
    expect(presented.card.receive).toMatchObject({ kind: "usdc", code: "USDC", amount: "$1,814.38" });
    expect(Object.keys(presented.card).sort()).toEqual(["noFee", "pay", "rateLine", "receive"]);
    const visible = JSON.stringify(presented.card);
    expect(visible).not.toContain("21,6");
    expect(visible).not.toContain("10,00");
    expect(visible).not.toContain("ajuste");
    expect(visible).not.toContain("margen");
  });

  it("puede ocultar la línea y dar vuelta la dirección", () => {
    const hidden = buildClientQuote({
      usd: 1814.38,
      bob: 22062.86,
      rate: 12.16,
      currency: "usd",
      direction: "foreign-to-bob",
      showRate: false,
      showNoFee: false,
    });
    expect(hidden.rateLine).toBeNull();
    expect(hidden.noFee).toBe(false);
    expect(hidden.pay.kind).toBe("usd");
    expect(hidden.pay.code).toBe("USD");
    expect(hidden.receive.kind).toBe("bob");
    expect(JSON.stringify(hidden)).not.toContain("12,16");
  });
});
