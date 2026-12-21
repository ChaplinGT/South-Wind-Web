import { feeAmount, cmp, add, sub } from "../money";
import { formatAmount } from "../format";
import { directionLabel, labelOf } from "../labels";
import { railLabel } from "../rails";

export type OperationSnapshot = {
  reference: string;
  clientName: string;
  clientNit: string | null;
  beneficiaryName: string;
  destinationLabel: string;
  railLabel: string;
  depositedAmount: string;
  depositedCurrency: string;
  receivedAmount: string;
  receivedCurrency: string;
  finalRateLabel: string | null;
  clientFeeLabel: string | null;
};

const FORBIDDEN = [
  /uif/i,
  /high\s*risk/i,
  /margen/i,
  /markup/i,
  /tipo de cambio base/i,
  /developer_fee/i,
  /orquest/i,
  /surcharge/i,
  /recargo interno/i,
];

export function clientCopyIsSafe(text: string): boolean {
  return !FORBIDDEN.some((pattern) => pattern.test(text));
}

export function displayMoney(amount: string | null | undefined, currency: string): string {
  if (!amount || !/^-?\d+(\.\d{1,2})?$/.test(amount)) return "Por confirmar";
  return formatAmount(amount, currency);
}

/** Tipo de cambio ya cobrado al cliente. Un 1 a 1 en dólares no se muestra. */
export function formatFinalRate(rate: string | number | null | undefined, quoteCurrency: string): string | null {
  if (rate === null || rate === undefined || rate === "") return null;
  const value = typeof rate === "number" ? rate : Number(rate);
  if (!Number.isFinite(value) || value <= 0) return null;
  const code = quoteCurrency.toLowerCase();
  if (code === "usd" || code === "usdc") return null;
  return `1 USDC = ${value.toFixed(4)} ${quoteCurrency.toUpperCase()}`;
}

export function clientFeeLabel(parts: { amount: string | null | undefined; currency: string }[]): string | null {
  const lines: string[] = [];
  for (const part of parts) {
    if (!part.amount) continue;
    try {
      if (cmp(part.amount, "0.00") <= 0) continue;
    } catch {
      continue;
    }
    lines.push(formatAmount(part.amount, part.currency));
  }
  return lines.length ? lines.join(" · ") : null;
}

function netAfterPercent(gross: string, percent: string | null | undefined): { net: string; fee: string | null } {
  try {
    const fee = feeAmount(gross, percent && percent.trim() ? percent : "0");
    if (cmp(fee, "0.00") <= 0) return { net: gross, fee: null };
    if (cmp(gross, fee) < 0) return { net: "0.00", fee };
    return { net: sub(gross, fee), fee };
  } catch {
    return { net: gross, fee: null };
  }
}

function referenceOr(reference: string | null | undefined, id: string, prefix: string): string {
  const clean = reference?.trim();
  if (clean) return clean;
  return `${prefix}-${id.slice(-6).toUpperCase()}`;
}

export function snapshotFromTransfer(input: {
  id: string;
  reference: string;
  amount: string;
  developerFee: string;
  totalDebit: string;
  currency: string;
  rail: string;
  beneficiaryName: string;
  responseJson: string;
  company: { legalName: string; nit: string | null };
}): OperationSnapshot {
  const instructions = readInstructions(input.responseJson);
  const rail = railLabel(input.rail);
  const fiat = instructions?.fiatAmount;
  const receivedCurrency = fiat
    ? (instructions?.destinationCurrency || input.currency || "usd").toLowerCase()
    : input.currency.toLowerCase() === "usd"
      ? "usd"
      : "usdc";
  return {
    reference: referenceOr(input.reference, input.id, "PAG"),
    clientName: input.company.legalName,
    clientNit: input.company.nit,
    beneficiaryName: input.beneficiaryName,
    destinationLabel: `${input.beneficiaryName} · ${rail}`,
    railLabel: rail,
    depositedAmount: input.totalDebit,
    depositedCurrency: "usdc",
    receivedAmount: fiat || input.amount,
    receivedCurrency,
    finalRateLabel: fiat ? formatFinalRate(instructions?.fxPerUsd ?? null, receivedCurrency) : null,
    clientFeeLabel: clientFeeLabel([{ amount: input.developerFee, currency: "usdc" }]),
  };
}

export function snapshotFromOrder(input: {
  id: string;
  reference: string | null;
  kind: string;
  bobAmount: string;
  rate: string;
  usdcAmount: string;
  feePercent: string;
  fixedFeeUsd: string | null;
  fixedFeeBob: string | null;
  beneficiary: { nickname: string; accountOwnerName: string; rail: string; bankName: string };
  company: { legalName: string; nit: string | null };
}): OperationSnapshot {
  const rail = railLabel(input.beneficiary.rail);
  const destination = `${input.beneficiary.accountOwnerName} · ${input.beneficiary.bankName} · ${rail}`;
  const percentFee = netAfterPercent(input.usdcAmount, input.feePercent);
  if (input.kind === "wallet") {
    const fixed = input.fixedFeeUsd;
    let deposited = input.usdcAmount;
    try {
      if (fixed && cmp(fixed, "0.00") > 0) deposited = add(input.usdcAmount, fixed);
    } catch {
      deposited = input.usdcAmount;
    }
    return {
      reference: referenceOr(input.reference, input.id, "ORD"),
      clientName: input.company.legalName,
      clientNit: input.company.nit,
      beneficiaryName: input.beneficiary.accountOwnerName || input.beneficiary.nickname,
      destinationLabel: destination,
      railLabel: rail,
      depositedAmount: deposited,
      depositedCurrency: "usdc",
      receivedAmount: percentFee.net,
      receivedCurrency: "usdc",
      finalRateLabel: formatFinalRate(input.rate, "bob"),
      clientFeeLabel: clientFeeLabel([
        { amount: fixed, currency: "usdc" },
        { amount: percentFee.fee, currency: "usdc" },
      ]),
    };
  }
  return {
    reference: referenceOr(input.reference, input.id, "ORD"),
    clientName: input.company.legalName,
    clientNit: input.company.nit,
    beneficiaryName: input.beneficiary.accountOwnerName || input.beneficiary.nickname,
    destinationLabel: destination,
    railLabel: rail,
    depositedAmount: input.bobAmount,
    depositedCurrency: "bob",
    receivedAmount: percentFee.net,
    receivedCurrency: "usdc",
    finalRateLabel: formatFinalRate(input.rate, "bob"),
    clientFeeLabel: clientFeeLabel([
      { amount: input.fixedFeeBob, currency: "bob" },
      { amount: percentFee.fee, currency: "usdc" },
    ]),
  };
}

export function snapshotFromLiquidacion(input: {
  id: string;
  reference: string | null;
  usdcAmount: string;
  fixedFeeUsd: string | null;
  rate: string | null;
  bobAmount: string | null;
  company: { legalName: string; nit: string | null };
  bank: { bankName: string; accountHolder: string; accountNumber: string } | null;
}): OperationSnapshot {
  const bank = input.bank;
  const destination = bank
    ? `${bank.accountHolder} · ${bank.bankName} · ${bank.accountNumber}`
    : "Cuenta en Bolivia";
  return {
    reference: referenceOr(input.reference, input.id, "LIQ"),
    clientName: input.company.legalName,
    clientNit: input.company.nit,
    beneficiaryName: bank?.accountHolder || input.company.legalName,
    destinationLabel: destination,
    railLabel: "Abono en Bolivia",
    depositedAmount: input.usdcAmount,
    depositedCurrency: "usdc",
    receivedAmount: input.bobAmount || "",
    receivedCurrency: "bob",
    finalRateLabel: formatFinalRate(input.rate, "bob"),
    clientFeeLabel: clientFeeLabel([{ amount: input.fixedFeeUsd, currency: "usd" }]),
  };
}

export function snapshotFromConversion(input: {
  id: string;
  reference: string | null;
  direction: string;
  amount: string;
  sourceCurrency: string;
  targetCurrency: string;
  bankSnapshot: string;
  receivedAmount: string | null;
  company: { legalName: string; nit: string | null };
}): OperationSnapshot {
  return {
    reference: referenceOr(input.reference, input.id, "CONV"),
    clientName: input.company.legalName,
    clientNit: input.company.nit,
    beneficiaryName: input.company.legalName,
    destinationLabel: input.bankSnapshot || "Cuenta en Bolivia",
    railLabel: labelOf(directionLabel, input.direction),
    depositedAmount: input.amount,
    depositedCurrency: input.sourceCurrency,
    receivedAmount: input.receivedAmount || "",
    receivedCurrency: input.targetCurrency,
    finalRateLabel: null,
    clientFeeLabel: null,
  };
}

function readInstructions(raw: string): { fiatAmount?: string; fxPerUsd?: number; destinationCurrency?: string } | null {
  try {
    const body = JSON.parse(raw) as {
      clientInstructions?: { fiatAmount?: string; fxPerUsd?: number; destinationCurrency?: string };
    };
    return body.clientInstructions ?? null;
  } catch {
    return null;
  }
}
