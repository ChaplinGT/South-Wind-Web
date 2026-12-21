import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { OperationReceiptDocument } from "@/components/operation-receipt";
import { PrintButton } from "@/components/print-button";
import { operationReceiptView } from "@/lib/operations/receipt";
import { getVisibleOperation } from "@/lib/operations/service";
import { readSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Comprobante de operación" };

export default async function OperationReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await readSession();
  if (!session) redirect("/ingresar");
  const { id } = await params;
  const operation = await getVisibleOperation(id, session);
  if (!operation) notFound();
  const view = operationReceiptView(operation);
  const back = session.role === "admin" ? "/admin/operaciones" : `/app/operaciones/${operation.id}`;
  return (
    <main className="min-h-screen bg-[#f3f7f8] px-4 py-6 print:bg-white print:p-0">
      <OperationReceiptDocument
        view={view}
        toolbar={
          <div className="flex flex-wrap gap-2">
            <Link className="btn-secondary" href={back}>Volver</Link>
            <PrintButton />
            <a className="btn-secondary" href={`/api/comprobantes/operacion/${operation.id}`}>Descargar PDF</a>
          </div>
        }
      />
    </main>
  );
}
