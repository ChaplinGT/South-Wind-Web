import Link from "next/link";
import { MarkReadButton } from "@/components/notice-actions";
import { Pill } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requireClient } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Avisos" };

export default async function NoticesPage() {
  const session = await requireClient();
  const notices = await prisma.clientNotice.findMany({
    where: { companyId: session.companyId },
    orderBy: { createdAt: "desc" },
  });
  const unread = notices.filter((notice) => !notice.readAt).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Avisos</h1>
          <p className="mt-2 text-sm text-teal-900/70">
            {unread === 0 ? "No tiene avisos nuevos." : `${unread} sin leer.`}
          </p>
        </div>
        {unread > 0 ? <MarkReadButton all /> : null}
      </div>
      <div className="space-y-3">
        {notices.map((notice) => (
          <article key={notice.id} className="card space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{notice.title}</p>
                <p className="text-xs text-teal-900/60">{formatDateTime(notice.createdAt)}</p>
              </div>
              {notice.readAt ? <Pill>Leído</Pill> : <Pill tone="wait">Nuevo</Pill>}
            </div>
            <pre className="whitespace-pre-wrap font-sans text-sm leading-6 text-teal-950">{notice.body}</pre>
            <div className="flex flex-wrap gap-2">
              <Link className="btn-secondary" href={`/app/operaciones/${notice.operationId}`}>Ver operación</Link>
              {notice.readAt ? null : <MarkReadButton id={notice.id} />}
            </div>
          </article>
        ))}
        {notices.length === 0 ? <p className="text-sm text-teal-900/70">Los avisos de cada etapa aparecerán aquí.</p> : null}
      </div>
    </div>
  );
}
