import { timingSafeEqual } from "crypto";

function bearerMatches(header: string | null, expected: string): boolean {
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i);
  if (!match) return false;
  const got = Buffer.from(match[1]);
  const want = Buffer.from(expected);
  if (got.length !== want.length) return false;
  return timingSafeEqual(got, want);
}

export function fxIngestAuth(header: string | null): "ok" | "unset" | "rejected" {
  const expected = process.env.FX_INGEST_TOKEN?.trim();
  if (!expected) return "unset";
  return bearerMatches(header, expected) ? "ok" : "rejected";
}

export function cronAuth(header: string | null): "ok" | "rejected" {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return "rejected";
  return bearerMatches(header, expected) ? "ok" : "rejected";
}
