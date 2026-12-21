import { formatDateTime } from "../format";
import { displayMoney } from "./snapshot";
import { OPERATION_STAGES, stageLabel, type StageClock } from "./stages";

export type OperationReceiptView = {
  reference: string;
  issuedAtLabel: string;
  clientName: string;
  clientNit: string | null;
  beneficiaryName: string;
  destinationLabel: string;
  railLabel: string;
  depositedLabel: string;
  receivedLabel: string;
  finalRateLabel: string | null;
  clientFeeLabel: string | null;
  milestones: { label: string; at: string | null }[];
};

export function operationReceiptView(
  operation: StageClock & {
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
  },
  issuedAt: Date = new Date(),
): OperationReceiptView {
  const times: Record<(typeof OPERATION_STAGES)[number], Date | null> = {
    confirmado: operation.confirmedAt,
    enviado: operation.sentAt,
    acreditado: operation.creditedAt,
  };
  const view: OperationReceiptView = {
    reference: operation.reference,
    issuedAtLabel: formatDateTime(issuedAt),
    clientName: operation.clientName,
    clientNit: operation.clientNit,
    beneficiaryName: operation.beneficiaryName,
    destinationLabel: operation.destinationLabel,
    railLabel: operation.railLabel,
    depositedLabel: displayMoney(operation.depositedAmount, operation.depositedCurrency),
    receivedLabel: displayMoney(operation.receivedAmount, operation.receivedCurrency),
    finalRateLabel: operation.finalRateLabel,
    clientFeeLabel: operation.clientFeeLabel,
    milestones: OPERATION_STAGES.map((stage) => ({
      label: stageLabel[stage],
      at: times[stage] ? formatDateTime(times[stage] as Date) : null,
    })),
  };
  return view;
}
