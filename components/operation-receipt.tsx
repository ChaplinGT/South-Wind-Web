import type { OperationReceiptView } from "@/lib/operations/receipt";
import { legalEntity } from "@/lib/brand";
import { Logo } from "@/components/logo";

export function OperationReceiptDocument({
  view,
  toolbar,
}: {
  view: OperationReceiptView;
  toolbar?: React.ReactNode;
}) {
  const rows = [
    ["Cliente", view.clientNit ? `${view.clientName} · NIT ${view.clientNit}` : view.clientName],
    ["Beneficiario", view.beneficiaryName],
    ["Destino", view.destinationLabel],
    ["Riel", view.railLabel],
    ["Monto depositado", view.depositedLabel],
    ["Monto recibido", view.receivedLabel],
    ...(view.finalRateLabel ? [["Tipo de cambio final", view.finalRateLabel]] : []),
    ...(view.clientFeeLabel ? [["Comisión", view.clientFeeLabel]] : []),
    ...view.milestones.map((item) => [item.label, item.at ?? "Pendiente"]),
  ];
  return (
    <article className="mx-auto max-w-3xl bg-white text-ink shadow-card print:shadow-none">
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: #fff !important; }
          @page { margin: 14mm; }
        }
      `}</style>
      {toolbar ? <div className="no-print border-b border-teal-100 px-6 py-4">{toolbar}</div> : null}
      <header className="bg-teal-800 px-6 py-5 text-white">
        <Logo variant="horizontal" className="h-12 w-auto" />
        <p className="mt-4 text-xs uppercase tracking-[0.16em] text-white/70">Comprobante de operación</p>
        <h1 className="font-display text-3xl">{view.reference}</h1>
      </header>
      <div className="space-y-6 px-6 py-6">
        <p className="text-sm text-teal-900/70">{legalEntity.name} · Emitido {view.issuedAtLabel}</p>
        <dl className="divide-y divide-teal-100">
          {rows.map(([label, value]) => (
            <div key={label} className="grid gap-1 py-3 sm:grid-cols-[180px_1fr]">
              <dt className="text-sm text-teal-900/60">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <footer className="pt-4 text-center text-xs text-teal-900/60">
          <p>Powered by Bridge</p>
          <p className="mt-1">Los servicios financieros regulados son prestados por Bridge.</p>
        </footer>
      </div>
    </article>
  );
}
