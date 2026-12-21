import { describe, expect, it } from "vitest";
import type { FxReading } from "@/lib/fx-board";
import { PRICING_DEFAULTS } from "@/lib/pricing";
import {
  MESA_ACH_USD,
  MESA_SWIFT_USD,
  bridgeClientPercent,
  bridgeRails,
  clientFeeUsd,
  defaultQuotePricing,
} from "@/lib/quote-fees";
import {
  DEFAULT_QUOTE_ADJUSTMENT,
  DEFAULT_QUOTE_RATE,
  MAX_ADJUSTMENT,
  MIN_ADJUSTMENT,
  buildClientQuote,
  clampAdjustment,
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
    expect(presented.card.breakdown).toBeNull();
    expect(Object.keys(presented.card).sort()).toEqual(["breakdown", "noFee", "pay", "rateLine", "receive"]);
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
    expect(hidden.breakdown).toBeNull();
    expect(JSON.stringify(hidden)).not.toContain("12,16");
  });

  it("mesa suma la comisión fija y puede mostrarla sin el ajuste", () => {
    expect(MESA_ACH_USD).toBe(30);
    expect(MESA_SWIFT_USD).toBe(50);
    const shown = presentClientQuote({
      amount: 1814.38,
      side: "foreign",
      baseRate: 12.16,
      adjustmentPercent: 0,
      currency: "usdc",
      direction: "bob-to-foreign",
      showRate: true,
      showNoFee: true,
      feeUsd: 30,
      showFeeLine: true,
    });
    expect(shown.usd).toBe(1814.38);
    expect(shown.feeUsd).toBe(30);
    expect(shown.feeBob).toBe(364.8);
    expect(shown.card.pay.amount).toBe("22.427,66");
    expect(shown.card.receive.amount).toBe("$1,814.38");
    expect(shown.card.noFee).toBe(false);
    expect(shown.card.breakdown).toEqual({
      fxAmount: "22.062,86 Bs",
      fee: "364,80 Bs",
      total: "22.427,66 Bs",
    });
    const visible = JSON.stringify(shown.card);
    expect(visible).not.toContain("ajuste");
    expect(visible).not.toContain("margen");
    expect(visible).not.toContain("%");

    const hidden = presentClientQuote({
      amount: 1814.38,
      side: "foreign",
      baseRate: 12.16,
      adjustmentPercent: 0,
      currency: "usd",
      direction: "foreign-to-bob",
      showRate: true,
      showNoFee: true,
      feeUsd: 50,
      showFeeLine: false,
    });
    expect(hidden.card.breakdown).toBeNull();
    expect(hidden.card.noFee).toBe(false);
    expect(hidden.card.pay.amount).toBe("$1,864.38");
    expect(hidden.card.receive.amount).toBe("22.062,86");
  });

  it("bridge precarga las comisiones del portal y el recargo solo con wallet propia", () => {
    const pricing = defaultQuotePricing();
    expect(pricing).toEqual({
      sendFeePercent: Number(PRICING_DEFAULTS.sendFeePercent),
      walletSurchargePercent: Number(PRICING_DEFAULTS.walletSurchargePercent),
      achFixedUsd: Number(PRICING_DEFAULTS.fixedSendFeeUsd),
      wireFixedUsd: Number(PRICING_DEFAULTS.wireFixedFeeUsd),
      standardFixedUsd: Number(PRICING_DEFAULTS.fixedSendFeeUsd),
    });
    expect(pricing.sendFeePercent).toBe(1);
    expect(pricing.walletSurchargePercent).toBe(0.25);
    expect(pricing.achFixedUsd).toBe(10);
    expect(pricing.wireFixedUsd).toBe(25);
    const rails = bridgeRails(pricing);
    expect(rails.map((rail) => [rail.id, rail.fixedUsd])).toEqual([
      ["ach", 10],
      ["wire", 25],
      ["sepa", 10],
      ["pix", 10],
      ["spei", 10],
      ["fps", 10],
    ]);
    expect(bridgeClientPercent(1, 0.25, true)).toBe(1.25);
    expect(bridgeClientPercent(1, 0.25, false)).toBe(1);
    expect(clientFeeUsd(1814.38, 1.25, 10)).toBe(32.68);
    expect(clientFeeUsd(1814.38, 1, 10)).toBe(28.14);

    const card = presentClientQuote({
      amount: 1814.38,
      side: "foreign",
      baseRate: 12.16,
      adjustmentPercent: 0.5,
      currency: "usdc",
      direction: "bob-to-foreign",
      showRate: true,
      showNoFee: false,
      feeUsd: clientFeeUsd(1814.38, bridgeClientPercent(1, 0.25, true), 10) ?? 0,
      showFeeLine: true,
    });
    expect(card.card.rateLine).toBe("1 USDC = 12,22 Bs");
    expect(card.card.breakdown).toEqual({
      fxAmount: "22.171,72 Bs",
      fee: "399,35 Bs",
      total: "22.571,07 Bs",
    });
    expect(card.card.receive.amount).toBe("$1,814.38");
    expect(clampAdjustment(5)).toBe(MAX_ADJUSTMENT);
    expect(clampAdjustment(-4)).toBe(MIN_ADJUSTMENT);
    expect(clampAdjustment(0.5)).toBe(0.5);
    const visible = JSON.stringify(card.card);
    expect(visible).not.toContain("0,50");
    expect(visible).not.toContain("1,25");
    expect(visible).not.toContain("0,25");
    expect(visible).not.toContain("margen");
    expect(visible).not.toContain("orquest");
  });
});
