import { formatDateTime } from "../format";
import { displayMoney } from "./snapshot";
import { highestReached, stageLabel, type OperationStage, type StageClock } from "./stages";

export type NoticeSource = {
  reference: string;
  stage: OperationStage;
  at: Date;
  clientName: string;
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

export function buildNotice(input: NoticeSource): { title: string; body: string } {
  const stage = stageLabel[input.stage];
  const lines = [
    "South Wind Global Services",
    `Operación ${input.reference}`,
    "",
    `Etapa: ${stage}`,
    formatDateTime(input.at),
    "",
    `Cliente: ${input.clientName}`,
    `Beneficiario: ${input.beneficiaryName}`,
    `Destino: ${input.destinationLabel}`,
    `Riel: ${input.railLabel}`,
    `Monto depositado: ${displayMoney(input.depositedAmount, input.depositedCurrency)}`,
    `Monto recibido: ${displayMoney(input.receivedAmount, input.receivedCurrency)}`,
  ];
  if (input.finalRateLabel) lines.push(`Tipo de cambio final: ${input.finalRateLabel}`);
  if (input.clientFeeLabel) lines.push(`Comisión: ${input.clientFeeLabel}`);
  lines.push("", "Los servicios financieros regulados son prestados por Bridge.");
  return { title: `Operación ${input.reference}: ${stage}`, body: lines.join("\n") };
}

export function noticeBodyFor(
  operation: Omit<NoticeSource, "stage" | "at"> & StageClock & { notices?: { stage: string; body: string }[] },
): string | null {
  const stage = highestReached(operation);
  if (!stage) return null;
  const stored = operation.notices?.find((item) => item.stage === stage);
  if (stored) return stored.body;
  const at = stage === "confirmado" ? operation.confirmedAt : stage === "enviado" ? operation.sentAt : operation.creditedAt;
  if (!at) return null;
  return buildNotice({ ...operation, stage, at }).body;
}
