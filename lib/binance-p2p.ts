import { averageNearMedian } from "./rates";

export const BINANCE_P2P_SEARCH_URL = "https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search";
export const BINANCE_LIVE_TIMEOUT_MS = 4500;
const MIN_MERCHANT_ADS = 3;
const PRICE_MIN = 6;
const PRICE_MAX = 30;

export type BinanceTradeType = "BUY" | "SELL";

export type BinanceP2PAd = {
  price?: string;
  classify?: string;
  privilegeType?: string | null;
};

export type BinanceP2PAdvertiser = {
  userType?: string | null;
};

export type BinanceP2PRow = {
  privilegeType?: string | null;
  adv?: BinanceP2PAd | null;
  advertiser?: BinanceP2PAdvertiser | null;
};

export type SavedBinanceQuote = {
  binanceCompra: number | null;
  binanceVenta: number | null;
  savedAt: string | null;
};

export type LiveBinanceQuote = {
  binanceCompra: number | null;
  binanceVenta: number | null;
  source: "live" | "saved";
  at: string;
  savedAt: string | null;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function usablePrice(value: string | undefined): number | null {
  if (!value) return null;
  const price = Number(value);
  if (!Number.isFinite(price) || price < PRICE_MIN || price > PRICE_MAX) return null;
  return price;
}

function isPromoted(row: BinanceP2PRow): boolean {
  return Boolean(row.privilegeType || row.adv?.privilegeType);
}

function isBlocked(row: BinanceP2PRow): boolean {
  return row.adv?.classify === "block";
}

function rowPrice(row: BinanceP2PRow): number | null {
  if (isPromoted(row) || isBlocked(row)) return null;
  return usablePrice(row.adv?.price);
}

function rowsFromBody(body: unknown): BinanceP2PRow[] {
  const data = (body as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as BinanceP2PRow[]) : [];
}

function binanceBodyFailed(body: unknown): boolean {
  if (!body || typeof body !== "object") return true;
  const payload = body as { success?: unknown; code?: unknown };
  if (payload.success === false) return true;
  if (typeof payload.code === "string" && payload.code !== "000000") return true;
  return false;
}

/** Precios de anuncios reales: sin promocionados ni bloqueados. Prefiere comerciantes verificados. */
export function representativeBinancePrices(body: unknown): number[] {
  if (binanceBodyFailed(body)) return [];
  const rows = rowsFromBody(body);
  const merchants: number[] = [];
  const others: number[] = [];
  for (const row of rows) {
    const price = rowPrice(row);
    if (price === null) continue;
    if (row.advertiser?.userType === "merchant") merchants.push(price);
    else others.push(price);
  }
  if (merchants.length >= MIN_MERCHANT_ADS) return merchants;
  return [...merchants, ...others];
}

export function representativeBinancePrice(body: unknown): number | null {
  const average = averageNearMedian(representativeBinancePrices(body));
  if (average === null) return null;
  return Math.round(average * 10000) / 10000;
}

export function binanceSearchPayload(tradeType: BinanceTradeType) {
  return {
    asset: "USDT",
    fiat: "BOB",
    page: 1,
    rows: 20,
    tradeType,
    publisherType: null,
    payTypes: [] as string[],
  };
}

export async function fetchBinanceSide(
  tradeType: BinanceTradeType,
  fetcher: FetchLike = fetch,
  timeoutMs = BINANCE_LIVE_TIMEOUT_MS,
): Promise<number | null> {
  try {
    const response = await fetcher(BINANCE_P2P_SEARCH_URL, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "SouthWindPortal/1.0",
      },
      body: JSON.stringify(binanceSearchPayload(tradeType)),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    return representativeBinancePrice(await response.json());
  } catch {
    return null;
  }
}

export async function fetchLiveBinanceQuote(
  fetcher: FetchLike = fetch,
  timeoutMs = BINANCE_LIVE_TIMEOUT_MS,
): Promise<{ binanceCompra: number | null; binanceVenta: number | null }> {
  const [binanceCompra, binanceVenta] = await Promise.all([
    fetchBinanceSide("BUY", fetcher, timeoutMs),
    fetchBinanceSide("SELL", fetcher, timeoutMs),
  ]);
  return { binanceCompra, binanceVenta };
}

function usableSaved(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

/** Si Binance no entrega ambas puntas, completa con el último valor guardado. */
export function resolveBinanceLiveQuote(
  live: { binanceCompra: number | null; binanceVenta: number | null },
  saved: SavedBinanceQuote,
  now = new Date(),
): LiveBinanceQuote {
  const liveBuy = usableSaved(live.binanceCompra);
  const liveSell = usableSaved(live.binanceVenta);
  if (liveBuy !== null && liveSell !== null) {
    return {
      binanceCompra: liveBuy,
      binanceVenta: liveSell,
      source: "live",
      at: now.toISOString(),
      savedAt: saved.savedAt,
    };
  }
  return {
    binanceCompra: liveBuy ?? usableSaved(saved.binanceCompra),
    binanceVenta: liveSell ?? usableSaved(saved.binanceVenta),
    source: "saved",
    at: saved.savedAt ?? now.toISOString(),
    savedAt: saved.savedAt,
  };
}

export function formatBinanceClock(iso: string): string {
  return new Intl.DateTimeFormat("es-BO", {
    timeZone: "America/La_Paz",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function formatBinanceSavedAt(iso: string): string {
  return new Intl.DateTimeFormat("es-BO", {
    timeZone: "America/La_Paz",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function binanceLiveStatusLabel(quote: Pick<LiveBinanceQuote, "source" | "at"> | null, loading: boolean): string {
  if (loading) return "Consultando Binance…";
  if (!quote) return "Último guardado";
  if (quote.source === "live") return `Binance en vivo · ${formatBinanceClock(quote.at)}`;
  if (!quote.at) return "Último guardado";
  return `Último guardado · ${formatBinanceSavedAt(quote.at)}`;
}
