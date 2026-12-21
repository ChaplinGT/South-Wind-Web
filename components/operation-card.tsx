import { StageTimeline } from "@/components/stage-timeline";
import { displayMoney } from "@/lib/operations/snapshot";
import { stageLabel, isOperationStage } from "@/lib/operations/stages";

export type OperationCardData = {
  id: string;
  reference: string;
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
  stage: string;
  confirmedAt: Date | null;
  sentAt: Date | null;
  creditedAt: Date | null;
};

export function OperationCard({
  operation,
  children,
}: {
  operation: OperationCardData;
  children?: React.ReactNode;
}) {
  const stage = isOperationStage(operation.stage) ? stageLabel[operation.stage] : "Pendiente";
  return (
    <article className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.14em] text-teal-800">{operation.reference}</p>
          <h2 className="font-display text-2xl">{operation.beneficiaryName}</h2>
          <p className="text-sm text-teal-900/70">{operation.clientName}</p>
        </div>
        <p className="rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-900">{stage}</p>
      </div>
      <StageTimeline confirmedAt={operation.confirmedAt} sentAt={operation.sentAt} creditedAt={operation.creditedAt} />
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <Fact label="Destino" value={operation.destinationLabel} />
        <Fact label="Riel" value={operation.railLabel} />
        <Fact label="Monto depositado" value={displayMoney(operation.depositedAmount, operation.depositedCurrency)} />
        <Fact label="Monto recibido" value={displayMoney(operation.receivedAmount, operation.receivedCurrency)} />
        {operation.finalRateLabel ? <Fact label="Tipo de cambio final" value={operation.finalRateLabel} /> : null}
        {operation.clientFeeLabel ? <Fact label="Comisión" value={operation.clientFeeLabel} /> : null}
      </dl>
      {children}
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-teal-900/60">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
