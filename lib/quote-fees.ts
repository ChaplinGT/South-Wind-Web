import { add, feeAmount } from "./money";
import { PRICING_DEFAULTS } from "./pricing";

/** Comisiones fijas de mesa de dinero. No son las del envío por Bridge. */
export const MESA_ACH_USD = 30;
export const MESA_SWIFT_USD = 50;

export type QuoteOperation = "zelle" | "mesa" | "bridge";
export type MesaRail = "ach" | "swift";
export type BridgeRailId = "ach" | "wire" | "sepa" | "pix" | "spei" | "fps";

/** Valores que el portal cobra al cliente. No incluye el costo interno de Bridge. */
export type QuotePricing = {
  sendFeePercent: number;
  walletSurchargePercent: number;
  achFixedUsd: number;
  wireFixedUsd: number;
  standardFixedUsd: number;
};

export type RailChoice = {
  id: string;
  label: string;
  feeTitle: string;
  fixedUsd: number;
};

export function quotePricingFromSettings(settings: {
  sendFeePercent: string;
  walletSurchargePercent: string;
  fixedSendFeeUsd: string;
  wireFixedFeeUsd: string;
}): QuotePricing {
  return {
    sendFeePercent: Number(settings.sendFeePercent),
    walletSurchargePercent: Number(settings.walletSurchargePercent),
    achFixedUsd: Number(settings.fixedSendFeeUsd),
    wireFixedUsd: Number(settings.wireFixedFeeUsd),
    standardFixedUsd: Number(settings.fixedSendFeeUsd),
  };
}

export function defaultQuotePricing(): QuotePricing {
  return quotePricingFromSettings(PRICING_DEFAULTS);
}

export function mesaRails(): RailChoice[] {
  return [
    { id: "ach", label: "ACH", feeTitle: "Comisión ACH", fixedUsd: MESA_ACH_USD },
    { id: "swift", label: "SWIFT", feeTitle: "Comisión SWIFT", fixedUsd: MESA_SWIFT_USD },
  ];
}

/** Mismos rieles y cargos fijos que methodsForCurrency: ACH, Wire y el cargo estándar para SEPA, PIX, SPEI y Faster Payments. */
export function bridgeRails(pricing: QuotePricing): RailChoice[] {
  return [
    { id: "ach", label: "ACH", feeTitle: "Comisión ACH", fixedUsd: pricing.achFixedUsd },
    { id: "wire", label: "Wire", feeTitle: "Comisión Wire", fixedUsd: pricing.wireFixedUsd },
    { id: "sepa", label: "SEPA", feeTitle: "Comisión SEPA", fixedUsd: pricing.standardFixedUsd },
    { id: "pix", label: "PIX", feeTitle: "Comisión PIX", fixedUsd: pricing.standardFixedUsd },
    { id: "spei", label: "SPEI", feeTitle: "Comisión SPEI", fixedUsd: pricing.standardFixedUsd },
    { id: "fps", label: "Faster Payments", feeTitle: "Comisión Faster Payments", fixedUsd: pricing.standardFixedUsd },
  ];
}

/** Igual que combinedSendPercent: el 0,25 % se suma solo cuando el envío sale de la wallet del cliente. */
export function bridgeClientPercent(sendPercent: number, surchargePercent: number, ownWallet: boolean): number {
  const send = Number.isFinite(sendPercent) ? sendPercent : 0;
  const extra = ownWallet && Number.isFinite(surchargePercent) ? surchargePercent : 0;
  return Math.round((send + extra) * 100) / 100;
}

/** Comisión al cliente: porcentaje sobre el principal, con la misma regla de centavos del portal, más el cargo fijo. */
export function clientFeeUsd(principalUsd: number, percent: number, fixedUsd: number): number | null {
  if (!Number.isFinite(principalUsd) || principalUsd < 0) return null;
  if (!Number.isFinite(percent) || percent < 0) return null;
  if (!Number.isFinite(fixedUsd) || fixedUsd < 0) return null;
  const variable = percent === 0 ? "0.00" : feeAmount(principalUsd.toFixed(2), percent.toFixed(2));
  return Number(add(variable, fixedUsd.toFixed(2)));
}
