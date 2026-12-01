export const BCB_TCO_URL = "https://www.bcb.gob.bo/bcb_tco_publico_ultima_cotizacion.php";

const TCO_MIN = 6;
const TCO_MAX = 30;

const MONTHS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

export type BcbTco = { ok: true; fecha: string; tco: string } | { ok: false; error: string };

export function laPazDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/La_Paz",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function spanishLongDateToIso(raw: string): string | null {
  const match = raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .match(/(\d{1,2}) de ([a-z]+) de (\d{4})/);
  if (!match) return null;
  const month = MONTHS[match[2]];
  const day = Number(match[1]);
  const year = Number(match[3]);
  if (!month || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Acepta "11,91" o "11.91". Rechaza montos con separador de miles y valores fuera de 6–30. */
export function parseTcoQuote(raw: string): number | null {
  const text = raw.trim().replace(/\s/g, "");
  if (!/^\d{1,2}[.,]\d{2}$/.test(text)) return null;
  const value = Number(text.replace(",", "."));
  if (!Number.isFinite(value) || value < TCO_MIN || value > TCO_MAX) return null;
  return value;
}

/**
 * Lee el TCO que el BCB publica para `fecha` (AAAA-MM-DD).
 * La serie diaria fechada manda. La cotización destacada solo se usa si su vigencia es esa fecha
 * y la serie no la trae. Si ambas existen y no coinciden, no hay valor utilizable.
 */
export function parseBcbTcoPage(html: string, fecha: string): BcbTco {
  const table = html.match(/<table class="tco-daily-table">([\s\S]*?)<\/table>/i);
  let fromSeries: number | null = null;
  let seriesCell: string | null = null;
  if (table) {
    for (const row of table[1].matchAll(/<tr>\s*<td>([^<]+)<\/td>\s*<td>([^<]+)<\/td>\s*<\/tr>/gi)) {
      if (spanishLongDateToIso(row[1]) !== fecha) continue;
      seriesCell = row[2];
      fromSeries = parseTcoQuote(row[2]);
    }
  }
  if (seriesCell !== null && fromSeries === null) {
    return { ok: false, error: "El TCO diario del BCB está fuera de rango." };
  }

  const headline = html.match(/class="tco-public-value"[^>]*>\s*Bs\s*([\d.,]+)/i);
  const vigencia = html.match(/class="tco-public-vigencia"[^>]*>\s*VIGENCIA:\s*([^<]+)/i);
  const headlineDate = vigencia ? spanishLongDateToIso(vigencia[1]) : null;
  const headlineValue = headline ? parseTcoQuote(headline[1]) : null;

  if (fromSeries !== null) {
    if (headlineDate === fecha && headlineValue !== null && headlineValue !== fromSeries) {
      return { ok: false, error: "La cotización y la serie diaria del BCB no coinciden." };
    }
    return { ok: true, fecha, tco: fromSeries.toFixed(4) };
  }
  if (headline && headlineDate === fecha && headlineValue === null) {
    return { ok: false, error: "El TCO del BCB está fuera de rango." };
  }
  if (headlineDate === fecha && headlineValue !== null) {
    return { ok: true, fecha, tco: headlineValue.toFixed(4) };
  }
  return { ok: false, error: "El BCB no publicó el TCO de esa fecha." };
}
