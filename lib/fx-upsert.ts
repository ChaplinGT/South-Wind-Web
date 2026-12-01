import { z } from "zod";

export const FX_FIELDS = ["tco", "binanceCompra", "binanceVenta", "okxCompra", "okxVenta"] as const;
export type FxField = (typeof FX_FIELDS)[number];
export type FxValues = Record<FxField, string | null>;
export type FxPatch = Partial<Record<FxField, string>>;

const rate = z.union([z.number(), z.string()]).transform((value, ctx) => {
  const parsed = typeof value === "number" ? value : Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Tipo de cambio no válido." });
    return z.NEVER;
  }
  return parsed.toFixed(4);
});

export const fxIngestSchema = z
  .object({
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe ser AAAA-MM-DD."),
    tco: rate.optional(),
    binanceCompra: rate.optional(),
    binanceVenta: rate.optional(),
    okxCompra: rate.optional(),
    okxVenta: rate.optional(),
  })
  .refine((data) => FX_FIELDS.some((field) => data[field] !== undefined), {
    message: "Indique al menos un tipo de cambio.",
    path: ["form"],
  });

export function fxWritePlan(existing: Partial<FxValues> | null, patch: FxPatch): { create: FxValues; update: FxPatch; merged: FxValues } {
  const create = Object.fromEntries(FX_FIELDS.map((field) => [field, patch[field] ?? null])) as FxValues;
  const update = Object.fromEntries(FX_FIELDS.filter((field) => patch[field] !== undefined).map((field) => [field, patch[field]])) as FxPatch;
  const merged = Object.fromEntries(
    FX_FIELDS.map((field) => [field, patch[field] !== undefined ? patch[field] : existing?.[field] ?? null]),
  ) as FxValues;
  return { create, update, merged };
}

export function utcDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}
