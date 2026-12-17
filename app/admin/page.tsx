import Link from "next/link";
import { AdminFxBoard } from "@/components/admin-fx";
import { QuickQuote } from "@/components/quick-quote";
import { KybPill } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatBusinessDate, latestAndPrevious, type FxReading } from "@/lib/fx-board";
import { formatDateShort } from "@/lib/format";
import { clientTypeLabel, labelOf } from "@/lib/labels";
import { quotePricingFromSettings } from "@/lib/quote-fees";
import { quoteSeedFromReading } from "@/lib/quick-quote";
import { getPricing } from "@/lib/settings";

export const metadata = { title: "Clientes" };

export default async function AdminClientsPage() {
  const [companies, fxRates, pricing] = await Promise.all([
    prisma.company.findMany({ orderBy: { createdAt: "desc" }, include: { users: true } }),
    prisma.fxRate.findMany({ orderBy: { fecha: "desc" } }),
    getPricing(),
  ]);
  const readings: FxReading[] = fxRates.map((row) => ({
    fecha: row.fecha,
    tco: row.tco === null ? null : Number(row.tco),
    binanceCompra: row.binanceCompra === null ? null : Number(row.binanceCompra),
    binanceVenta: row.binanceVenta === null ? null : Number(row.binanceVenta),
    okxCompra: row.okxCompra === null ? null : Number(row.okxCompra),
    okxVenta: row.okxVenta === null ? null : Number(row.okxVenta),
    createdAt: row.createdAt,
  }));
  const current = latestAndPrevious(readings);
  const quoteSeed = quoteSeedFromReading(current?.latest ?? null, current ? formatBusinessDate(current.latest.fecha) : null);
  return (
    <div className="space-y-8">
      <QuickQuote seed={quoteSeed} pricing={quotePricingFromSettings(pricing)} />
      <AdminFxBoard rows={readings} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Clientes</h1>
          <p className="mt-1 text-sm text-teal-900/70">{companies.length} empresas en el portal.</p>
        </div>
        <Link className="btn-primary" href="/admin/vincular">Vincular cliente de Bridge</Link>
      </div>
      <div className="overflow-x-auto rounded-3xl bg-white shadow-card">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-teal-900/50">
            <tr>
              {["Empresa", "NIT", "Tipo", "KYB", "Origen", "Alta"].map((heading) => (
                <th key={heading} className="px-4 py-3 font-medium">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {companies.map((company) => (
              <tr key={company.id} className="border-t border-teal-50">
                <td className="px-4 py-3">
                  <Link className="font-semibold text-teal-900" href={`/admin/clientes/${company.id}`}>{company.legalName}</Link>
                  <p className="text-xs text-teal-900/60">{company.city}</p>
                </td>
                <td className="px-4 py-3">{company.nit}</td>
                <td className="px-4 py-3">{labelOf(clientTypeLabel, company.clientType)}</td>
                <td className="px-4 py-3"><KybPill status={company.kybStatus} /></td>
                <td className="px-4 py-3">{company.onboardingSource === "invited" ? "Vinculado" : "Registro"}</td>
                <td className="px-4 py-3">{formatDateShort(company.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
