import { redirect } from "next/navigation";
import { PortalShell } from "@/components/shell";
import { prisma } from "@/lib/db";
import { readSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const baseItems = [
  { href: "/app", label: "Inicio" },
  { href: "/app/cuenta", label: "Cuenta virtual" },
  { href: "/app/enviar", label: "Enviar pago" },
  { href: "/app/beneficiarios", label: "Beneficiarios" },
  { href: "/app/operaciones", label: "Operaciones" },
  { href: "/app/conversiones", label: "Conversiones" },
  { href: "/app/movimientos", label: "Movimientos" },
  { href: "/app/extractos", label: "Extractos" },
  { href: "/app/verificacion", label: "Verificación" },
  { href: "/app/perfil", label: "Perfil" },
];

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const session = await readSession();
  if (!session) redirect("/api/auth/logout");
  if (session.role !== "client") redirect("/admin");
  const company = session.companyId
    ? await prisma.company.findUnique({ where: { id: session.companyId } })
    : null;
  const unread = session.companyId
    ? await prisma.clientNotice.count({ where: { companyId: session.companyId, readAt: null } })
    : 0;
  const items = [
    ...baseItems.slice(0, 5),
    { href: "/app/avisos", label: unread > 0 ? `Avisos (${unread})` : "Avisos" },
    ...baseItems.slice(5),
  ];
  return (
    <PortalShell items={items} user={{ name: company?.tradeName || session.name, email: session.email }} eyebrow="Su cuenta" mock={false}>
      {children}
    </PortalShell>
  );
}
