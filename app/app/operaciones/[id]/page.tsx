import Link from "next/link";
import { notFound } from "next/navigation";
import { OperationCard } from "@/components/operation-card";
import { getVisibleOperation } from "@/lib/operations/service";
import { requireClient } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operación" };

export default async function ClientOperationPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireClient();
  const { id } = await params;
  const operation = await getVisibleOperation(id, session);
  if (!operation) notFound();
  return (
    <div className="space-y-4">
      <Link className="text-sm font-semibold text-teal-800" href="/app/operaciones">Volver a operaciones</Link>
      <OperationCard operation={operation}>
        <div className="flex flex-wrap gap-2">
          <Link className="btn-primary" href={`/comprobantes/operacion/${operation.id}`}>Comprobante de operación</Link>
          <a className="btn-secondary" href={`/api/comprobantes/operacion/${operation.id}`}>Descargar PDF</a>
        </div>
      </OperationCard>
    </div>
  );
}
