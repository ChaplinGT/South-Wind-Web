import Link from "next/link";
import { OperationCard } from "@/components/operation-card";
import { listOperations } from "@/lib/operations/service";
import { requireClient } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operaciones" };

export default async function ClientOperationsPage() {
  const session = await requireClient();
  const operations = await listOperations(session.companyId);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-4xl">Operaciones</h1>
        <p className="mt-2 text-sm text-teal-900/70">Cada operación muestra cuándo quedó confirmada, enviada y acreditada.</p>
      </div>
      {operations.map((operation) => (
        <OperationCard key={operation.id} operation={operation}>
          <div className="flex flex-wrap gap-2">
            <Link className="btn-secondary" href={`/app/operaciones/${operation.id}`}>Ver detalle</Link>
            <Link className="btn-secondary" href={`/comprobantes/operacion/${operation.id}`}>Comprobante</Link>
          </div>
        </OperationCard>
      ))}
      {operations.length === 0 ? <p className="text-sm text-teal-900/70">Cuando registre un pago o una liquidación, la operación aparecerá aquí.</p> : null}
    </div>
  );
}
