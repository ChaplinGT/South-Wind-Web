import { formatDateTime } from "@/lib/format";
import {
  formatBs,
  formatBusinessDate,
  formatPct,
  lastBusinessDays,
  latestAndPrevious,
  percentChange,
  type FxReading,
} from "@/lib/fx-board";

export function AdminFxBoard({ rows }: { rows: FxReading[] }) {
  const current = latestAndPrevious(rows);
  const days = lastBusinessDays(rows, 5);
  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-display text-3xl">Tipo de cambio</h2>
        <p className="mt-1 text-sm text-teal-900/70">Fuentes: BCB, Binance P2P y OKX P2P. Bolivianos por 1 USD (TCO) y por 1 USDT (P2P).</p>
      </div>
      {!current ? <p className="text-sm text-teal-900/70">Aún no hay lecturas.</p> : <Today reading={current.latest} previous={current.previous} />}
      <div className="overflow-x-auto rounded-3xl bg-white shadow-card">
        <div className="px-4 pt-4">
          <h3 className="font-semibold">TCO BCB – últimos 5 días hábiles</h3>
        </div>
        <table className="mt-2 w-full min-w-[28rem] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-teal-900/50">
            <tr>
              <th className="px-4 py-3 font-medium">Fecha</th>
              <th className="px-4 py-3 text-right font-medium">TCO</th>
              <th className="px-4 py-3 text-right font-medium">Vs día hábil anterior</th>
            </tr>
          </thead>
          <tbody>
            {days.map(({ row, previousBusiness }) => (
              <tr key={row.fecha.toISOString()} className="border-t border-teal-50">
                <td className="px-4 py-3">{formatBusinessDate(row.fecha)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{row.tco === null ? "—" : formatBs(row.tco)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatPct(previousBusiness ? percentChange(row.tco, previousBusiness.tco) : null)}</td>
              </tr>
            ))}
            {days.length === 0 ? (
              <tr><td className="px-4 py-3 text-teal-900/60" colSpan={3}>Sin días hábiles cargados.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Today({ reading, previous }: { reading: FxReading; previous: FxReading | null }) {
  const rows = [
    { source: "Binance P2P", buy: reading.binanceCompra, sell: reading.binanceVenta, prevBuy: previous?.binanceCompra, prevSell: previous?.binanceVenta },
    { source: "OKX P2P", buy: reading.okxCompra, sell: reading.okxVenta, prevBuy: previous?.okxCompra, prevSell: previous?.okxVenta },
  ];
  return (
    <div className="space-y-3 rounded-3xl bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-teal-800">Lectura del día</p>
          <p className="mt-1 font-display text-4xl">{reading.tco === null ? "—" : <>{formatBs(reading.tco)} <span className="text-lg">Bs</span></>}</p>
          <p className="text-sm text-teal-900/70">TCO BCB · vs lectura anterior {formatPct(previous ? percentChange(reading.tco, previous.tco) : null)}</p>
        </div>
        <p className="text-sm text-teal-900/70">{formatBusinessDate(reading.fecha)} · {formatDateTime(reading.createdAt)}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-teal-900/50">
            <tr>
              {["Fuente", "Compra", "Venta", "Compra vs BCB", "Venta vs BCB", "Compra vs anterior", "Venta vs anterior"].map((heading) => (
                <th key={heading} className={`px-2 py-2 font-medium ${heading === "Fuente" ? "text-left" : "text-right"}`}>{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.source} className="border-t border-teal-50">
                <td className="px-2 py-2 font-medium">{row.source}</td>
                <td className="px-2 py-2 text-right tabular-nums">{row.buy === null ? "—" : formatBs(row.buy)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{row.sell === null ? "—" : formatBs(row.sell)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{formatPct(percentChange(row.buy, reading.tco))}</td>
                <td className="px-2 py-2 text-right tabular-nums">{formatPct(percentChange(row.sell, reading.tco))}</td>
                <td className="px-2 py-2 text-right tabular-nums">{formatPct(percentChange(row.buy, row.prevBuy ?? null))}</td>
                <td className="px-2 py-2 text-right tabular-nums">{formatPct(percentChange(row.sell, row.prevSell ?? null))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
