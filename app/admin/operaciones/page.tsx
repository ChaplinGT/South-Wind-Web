import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { OperationCard } from "@/components/operation-card";
import { StageActions } from "@/components/stage-actions";
import { noticeBodyFor } from "@/lib/operations/copy";
import { listOperations } from "@/lib/operations/service";
import { mailIsConfigured } from "@/lib/operations/mail";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operaciones" };

export default async function AdminOperationsPage() {
  const operations = await listOperations();
  const mailReady = mailIsConfigured();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-4xl">Operaciones</h1>
        <p className="mt-2 max-w-2xl text-sm text-teal-950/75">
          Avance la etapa Confirmado, Enviado o Acreditado. El portal guarda el hito, deja el aviso en la bandeja del cliente
          {mailReady ? " y lo envía a su correo." : ". El correo automático no está configurado: copie el aviso para WhatsApp o para su correo."}
        </p>
      </div>
      {operations.map((operation) => {
        const text = noticeBodyFor(operation);
        return (
          <OperationCard key={operation.id} operation={operation}>
            <div className="flex flex-wrap gap-2">
              <Link className="btn-secondary" href={`/comprobantes/operacion/${operation.id}`}>Comprobante</Link>
              <a className="btn-secondary" href={`/api/comprobantes/operacion/${operation.id}`}>Descargar PDF</a>
              {text ? <CopyButton value={text} label="Copiar aviso" /> : null}
            </div>
            <StageActions key={`${operation.id}-${operation.stage}`} id={operation.id} stage={operation.stage} />
          </OperationCard>
        );
      })}
      {operations.length === 0 ? <p className="text-sm text-teal-900/70">Todavía no hay operaciones.</p> : null}
    </div>
  );
}
