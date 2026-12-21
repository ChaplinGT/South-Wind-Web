import type { FxReading } from "./fx-board";

/** Bolivianos por 1 USD/USDC cuando no hay Binance compra ni TCO. */
export const DEFAULT_QUOTE_RATE = 12.16;

/** Ajuste inicial sobre el tipo de cambio base. */
export const DEFAULT_QUOTE_ADJUSTMENT = 0.5;

export const MIN_ADJUSTMENT = -3;
export const MAX_ADJUSTMENT = 3;

export type QuoteCurrency = "usdc" | "usd";
export type AmountSide = "foreign" | "bob";
export type QuoteDirection = "bob-to-foreign" | "foreign-to-bob";

export type QuotePreset = {
  id: string;
  label: string;
  rate: number;
};

export type QuoteSeed = {
  rate: number;
  source: string;
  asOf: string | null;
  presets: QuotePreset[];
};

export type QuoteSide = {
  kind: "bob" | "usdc" | "usd";
  code: string;
  minor: string | null;
  amount: string;
  suffix: string | null;
};

/** Desglose visible para el cliente. Solo importes, en la moneda del depósito. */
export type QuoteBreakdown = {
  fxAmount: string;
  fee: string;
  total: string;
};

/** Lo único que puede pintarse en la tarjeta. No incluye base, ajuste ni margen. */
export type ClientQuoteCard = {
  pay: QuoteSide;
  receive: QuoteSide;
  rateLine: string | null;
  noFee: boolean;
  breakdown: QuoteBreakdown | null;
};

const presetFields: { id: string; label: string; pick: (reading: FxReading) => number | null }[] = [
  { id: "tco", label: "TCO BCB", pick: (reading) => reading.tco },
  { id: "binance-compra", label: "Binance compra", pick: (reading) => reading.binanceCompra },
  { id: "binance-venta", label: "Binance venta", pick: (reading) => reading.binanceVenta },
];

function usableRate(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

export function quoteSeedFromReading(reading: FxReading | null, asOf: string | null): QuoteSeed {
  const presets: QuotePreset[] = [];
  if (reading) {
    for (const field of presetFields) {
      const rate = usableRate(field.pick(reading));
      if (rate !== null) presets.push({ id: field.id, label: field.label, rate });
    }
  }
  const binanceBuy = presets.find((preset) => preset.id === "binance-compra");
  const tco = presets.find((preset) => preset.id === "tco");
  const preferred = binanceBuy ?? tco;
  if (!preferred) {
    return { rate: DEFAULT_QUOTE_RATE, source: "Referencia inicial", asOf: presets.length > 0 ? asOf : null, presets };
  }
  return { rate: preferred.rate, source: preferred.label, asOf, presets };
}

/** Actualiza los atajos de Binance con una lectura nueva y recalcula la base si corresponde. */
export function quoteSeedWithBinance(
  seed: QuoteSeed,
  binanceCompra: number | null,
  binanceVenta: number | null,
): QuoteSeed {
  const tco = seed.presets.find((preset) => preset.id === "tco");
  const reading: FxReading = {
    fecha: new Date(0),
    tco: tco?.rate ?? null,
    binanceCompra,
    binanceVenta,
    okxCompra: null,
    okxVenta: null,
    createdAt: new Date(0),
  };
  return quoteSeedFromReading(reading, seed.asOf);
}

/**
 * Acepta 1814.38, 1814,38, 1,814.38 y 1.814,38.
 * Con un solo separador, tres dígitos finales se leen como miles (1.814 → 1814).
 */
export function parseDecimal(raw: string, allowNegative = false): number | null {
  let text = raw.trim().replace(/\s+/g, "");
  if (!text) return null;
  let sign = 1;
  if (text.startsWith("+") || text.startsWith("-")) {
    if (text.startsWith("-")) sign = -1;
    text = text.slice(1);
  }
  if (sign < 0 && !allowNegative) return null;
  if (!text || !/^[\d.,]+$/.test(text)) return null;
  const normalized = normalizeDecimal(text);
  if (normalized === null || !/^\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return sign < 0 ? -value : value;
}

function normalizeDecimal(text: string): string | null {
  const comma = text.lastIndexOf(",");
  const dot = text.lastIndexOf(".");
  if (comma !== -1 && dot !== -1) {
    const decimal = comma > dot ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    const parts = text.split(thousands).join("").split(decimal);
    if (parts.length !== 2 || !parts[0]) return null;
    if (!parts[1]) return parts[0];
    return `${parts[0]}.${parts[1]}`;
  }
  const sep = comma !== -1 ? "," : dot !== -1 ? "." : "";
  if (!sep) return text;
  const parts = text.split(sep);
  if (parts.some((part) => part.length === 0) || !parts[0]) return null;
  if (parts.length > 2) {
    if (!parts.slice(1).every((part) => part.length === 3)) return null;
    return parts.join("");
  }
  const frac = parts[1] ?? "";
  if (!frac) return parts[0];
  if (frac.length === 3) return `${parts[0]}${frac}`;
  return `${parts[0]}.${frac}`;
}

export function clampAdjustment(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_ADJUSTMENT, Math.max(MIN_ADJUSTMENT, rounded));
}

/** Tipo de cambio final en bolivianos por 1 USD/USDC, redondeado a centavos como la tarjeta. */
export function finalRate(base: number, percent: number): number | null {
  if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(percent)) return null;
  const next = base * (1 + percent / 100);
  if (!Number.isFinite(next) || next <= 0) return null;
  const rounded = Math.round((next + Number.EPSILON) * 100) / 100;
  return rounded > 0 ? rounded : null;
}

export function roundMoney(value: number): number {
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * 100 + 1e-8)) / 100;
}

export function quoteAmounts(
  amount: number,
  side: AmountSide,
  rate: number,
): { usd: number; bob: number } | null {
  if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(rate) || rate <= 0) return null;
  if (side === "foreign") {
    const usd = roundMoney(amount);
    return { usd, bob: roundMoney(usd * rate) };
  }
  const bob = roundMoney(amount);
  return { bob, usd: roundMoney(bob / rate) };
}

export function formatRate(rate: number): string {
  const rounded = Math.round(rate * 10000) / 10000;
  const fraction = rounded.toFixed(4).split(".")[1]?.replace(/0+$/, "") ?? "";
  const digits = Math.min(4, Math.max(2, fraction.length));
  return new Intl.NumberFormat("es-BO", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(rounded);
}

export function formatRateInput(rate: number): string {
  const rounded = Math.round(rate * 10000) / 10000;
  const [whole, fraction = ""] = rounded.toFixed(4).split(".");
  const trimmed = fraction.replace(/0+$/, "");
  const digits = (trimmed + "00").slice(0, Math.max(2, trimmed.length));
  return `${whole},${digits}`;
}

export function formatPercentInput(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const body = Math.abs(rounded).toFixed(2).replace(".", ",");
  return rounded < 0 ? `-${body}` : body;
}

export function formatBobAmount(value: number): string {
  return new Intl.NumberFormat("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatUsdAmount(value: number): string {
  const body = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `$${body}`;
}

export function formatRateLine(rate: number, currency: QuoteCurrency): string {
  const code = currency === "usdc" ? "USDC" : "USD";
  return `1 ${code} = ${formatRate(rate)} Bs`;
}

function depositMoney(kind: "bob" | "foreign", bob: number, usd: number): string {
  return kind === "bob" ? `${formatBobAmount(bob)} Bs` : formatUsdAmount(usd);
}

function foreignSide(currency: QuoteCurrency, usd: number | null): QuoteSide {
  return {
    kind: currency,
    code: currency === "usdc" ? "USDC" : "USD",
    minor: null,
    amount: usd === null ? "—" : formatUsdAmount(usd),
    suffix: null,
  };
}

function bobSide(bob: number | null): QuoteSide {
  return {
    kind: "bob",
    code: "Bs",
    minor: "BOB",
    amount: bob === null ? "—" : formatBobAmount(bob),
    suffix: bob === null ? null : "Bs",
  };
}

export function buildClientQuote(input: {
  usd: number | null;
  bob: number | null;
  rate: number | null;
  currency: QuoteCurrency;
  direction: QuoteDirection;
  showRate: boolean;
  showNoFee: boolean;
  breakdown?: QuoteBreakdown | null;
}): ClientQuoteCard {
  const foreign = foreignSide(input.currency, input.usd);
  const local = bobSide(input.bob);
  const payingBolivianos = input.direction === "bob-to-foreign";
  return {
    pay: payingBolivianos ? local : foreign,
    receive: payingBolivianos ? foreign : local,
    rateLine: input.showRate && input.rate !== null ? formatRateLine(input.rate, input.currency) : null,
    noFee: input.showNoFee,
    breakdown: input.breakdown ?? null,
  };
}

export function presentClientQuote(input: {
  amount: number | null;
  side: AmountSide;
  baseRate: number | null;
  adjustmentPercent: number | null;
  currency: QuoteCurrency;
  direction: QuoteDirection;
  showRate: boolean;
  showNoFee: boolean;
  feeUsd?: number;
  showFeeLine?: boolean;
}): {
  card: ClientQuoteCard;
  finalRate: number | null;
  usd: number | null;
  bob: number | null;
  feeUsd: number;
  feeBob: number;
} {
  const rate =
    input.baseRate !== null && input.adjustmentPercent !== null
      ? finalRate(input.baseRate, input.adjustmentPercent)
      : null;
  const amounts = input.amount !== null && rate !== null ? quoteAmounts(input.amount, input.side, rate) : null;
  const feeUsd = amounts && rate && input.feeUsd && input.feeUsd > 0 ? roundMoney(input.feeUsd) : 0;
  const feeBob = feeUsd > 0 && rate ? roundMoney(feeUsd * rate) : 0;
  const payingBolivianos = input.direction === "bob-to-foreign";
  const payUsd = amounts && feeUsd > 0 && !payingBolivianos ? roundMoney(amounts.usd + feeUsd) : amounts?.usd ?? null;
  const payBob = amounts && feeUsd > 0 && payingBolivianos ? roundMoney(amounts.bob + feeBob) : amounts?.bob ?? null;
  const breakdown =
    input.showFeeLine && feeUsd > 0 && amounts && payUsd !== null && payBob !== null
      ? {
          fxAmount: depositMoney(payingBolivianos ? "bob" : "foreign", amounts.bob, amounts.usd),
          fee: depositMoney(payingBolivianos ? "bob" : "foreign", feeBob, feeUsd),
          total: depositMoney(payingBolivianos ? "bob" : "foreign", payBob, payUsd),
        }
      : null;
  return {
    finalRate: rate,
    usd: amounts?.usd ?? null,
    bob: amounts?.bob ?? null,
    feeUsd,
    feeBob,
    card: buildClientQuote({
      usd: payUsd,
      bob: payBob,
      rate,
      currency: input.currency,
      direction: input.direction,
      showRate: input.showRate,
      showNoFee: feeUsd > 0 ? false : input.showNoFee,
      breakdown,
    }),
  };
}
