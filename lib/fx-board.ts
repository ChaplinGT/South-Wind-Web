export type FxReading = {
  fecha: Date;
  tco: number | null;
  binanceCompra: number | null;
  binanceVenta: number | null;
  okxCompra: number | null;
  okxVenta: number | null;
  createdAt: Date;
};

export function percentChange(current: number | null, base: number | null): number | null {
  if (current === null || base === null) return null;
  if (!Number.isFinite(current) || !Number.isFinite(base) || base === 0) return null;
  return ((current - base) / base) * 100;
}

export function formatBs(value: number): string {
  return new Intl.NumberFormat("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 100) / 100;
  const body = new Intl.NumberFormat("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(rounded));
  if (rounded > 0) return `+${body}%`;
  if (rounded < 0) return `-${body}%`;
  return `${body}%`;
}

export function isBusinessDay(fecha: Date): boolean {
  const day = fecha.getUTCDay();
  return day !== 0 && day !== 6;
}

export function formatBusinessDate(fecha: Date): string {
  const weekday = new Intl.DateTimeFormat("es-BO", { weekday: "long", timeZone: "UTC" }).format(fecha);
  const day = String(fecha.getUTCDate()).padStart(2, "0");
  const month = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${day}/${month}`;
}

export function latestAndPrevious(rows: FxReading[]): { latest: FxReading; previous: FxReading | null } | null {
  const sorted = [...rows].sort((a, b) => b.fecha.getTime() - a.fecha.getTime());
  const latest = sorted[0];
  if (!latest) return null;
  return { latest, previous: sorted[1] ?? null };
}

export function lastBusinessDays(rows: FxReading[], count = 5): { row: FxReading; previousBusiness: FxReading | null }[] {
  const business = [...rows]
    .filter((row) => isBusinessDay(row.fecha))
    .sort((a, b) => a.fecha.getTime() - b.fecha.getTime());
  return business.slice(-count).reverse().map((row) => {
    const index = business.findIndex((item) => item.fecha.getTime() === row.fecha.getTime());
    return { row, previousBusiness: index > 0 ? business[index - 1] : null };
  });
}
