import { formatDateTime } from "@/lib/format";

export function StageTimeline({
  confirmedAt,
  sentAt,
  creditedAt,
}: {
  confirmedAt: Date | null;
  sentAt: Date | null;
  creditedAt: Date | null;
}) {
  const steps = [
    { label: "Confirmado", at: confirmedAt },
    { label: "Enviado", at: sentAt },
    { label: "Acreditado", at: creditedAt },
  ];
  return (
    <ol aria-label="Etapas de la operación" className="grid gap-3 sm:grid-cols-3">
      {steps.map((step, index) => (
        <li
          key={step.label}
          className={`rounded-2xl border px-4 py-3 ${step.at ? "border-teal-800 bg-teal-50" : "border-teal-100"}`}
        >
          <p className="text-xs uppercase tracking-[0.14em] text-teal-800">{step.at ? `Etapa ${index + 1}` : "Pendiente"}</p>
          <p className="mt-1 font-semibold">{step.label}</p>
          <p className="mt-1 text-sm text-teal-900/70">{step.at ? formatDateTime(step.at) : "Todavía no"}</p>
        </li>
      ))}
    </ol>
  );
}
