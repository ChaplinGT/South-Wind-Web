import { timingSafeEqual } from "crypto";

export function fxIngestAuth(header: string | null): "ok" | "unset" | "rejected" {
  const expected = process.env.FX_INGEST_TOKEN?.trim();
  if (!expected) return "unset";
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i);
  if (!match) return "rejected";
  const got = Buffer.from(match[1]);
  const want = Buffer.from(expected);
  if (got.length !== want.length) return "rejected";
  return timingSafeEqual(got, want) ? "ok" : "rejected";
}
