import type { ClientQuoteCard, QuoteSide } from "@/lib/quick-quote";
import { Logo } from "./logo";

export function CurrencyGlyph({
  kind,
  className = "h-6 w-6",
}: {
  kind: QuoteSide["kind"];
  className?: string;
}) {
  return (
    <span className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-full ring-1 ring-black/10 ${className}`}>
      {kind === "bob" ? <BoliviaFlag /> : null}
      {kind === "usd" ? <UnitedStatesFlag /> : null}
      {kind === "usdc" ? <UsdcMark /> : null}
    </span>
  );
}

export function QuoteCard({ model }: { model: ClientQuoteCard }) {
  const rate = model.rateLine ? ` ${model.rateLine}.` : "";
  const breakdown = model.breakdown
    ? ` Monto por tipo de cambio ${model.breakdown.fxAmount}. Comisión ${model.breakdown.fee}. Total ${model.breakdown.total}.`
    : model.noFee
      ? " Sin comisión."
      : "";
  return (
    <article
      className="overflow-hidden rounded-[28px] bg-white shadow-[0_18px_40px_-24px_rgba(16,46,51,0.45)] ring-1 ring-teal-900/10"
      aria-label={`Cotización. Deposita ${model.pay.code} ${model.pay.amount}. Recibe ${model.receive.code} ${model.receive.amount}.${rate}${breakdown}`}
    >
      <div className="h-1.5 bg-teal-800" />
      <div className="px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex items-center gap-2">
          <Logo variant="markOnLight" className="h-9 w-9 shrink-0" />
          <p className="truncate text-xs font-semibold uppercase tracking-[0.16em] text-teal-800">South Wind</p>
        </div>
        {model.rateLine ? (
          <p className="mt-3 flex items-center gap-1.5 text-[15px] font-semibold text-teal-800">
            <TrendIcon />
            <span>{model.rateLine}</span>
          </p>
        ) : null}
        <div className="mt-4">
          <SideBlock label="Deposita" side={model.pay} />
          {model.breakdown ? <Breakdown breakdown={model.breakdown} /> : model.noFee ? <NoFeeNote /> : null}
          <div className="relative my-4 h-10">
            <div className="absolute inset-x-0 top-1/2 border-t border-teal-100" />
            <span className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-teal-800 text-white ring-4 ring-white">
              <ArrowDown />
            </span>
          </div>
          <SideBlock label="Recibe" side={model.receive} />
        </div>
      </div>
    </article>
  );
}

function SideBlock({ label, side }: { label: string; side: QuoteSide }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">{label}</p>
      <div className="mt-2.5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CurrencyGlyph kind={side.kind} className="h-12 w-12" />
          <p className="min-w-0">
            <span className="block text-lg font-semibold leading-tight">{side.code}</span>
            {side.minor ? (
              <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-900/40">{side.minor}</span>
            ) : null}
          </p>
        </div>
        <p className="whitespace-nowrap text-right leading-none">
          <span className="text-[clamp(1.35rem,4.4vw,1.9rem)] font-semibold tabular-nums tracking-tight">{side.amount}</span>
          {side.suffix ? <span className="ml-1 text-sm font-semibold text-teal-900/55">{side.suffix}</span> : null}
        </p>
      </div>
    </div>
  );
}

function Breakdown({ breakdown }: { breakdown: NonNullable<ClientQuoteCard["breakdown"]> }) {
  const rows = [
    { label: "Monto por TC", value: breakdown.fxAmount, strong: false },
    { label: "Comisión", value: breakdown.fee, strong: false },
    { label: "Total", value: breakdown.total, strong: true },
  ];
  return (
    <dl className="mt-4 space-y-1.5 border-t border-teal-100 pt-3 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-3">
          <dt className={row.strong ? "font-semibold text-ink" : "text-teal-900/70"}>{row.label}</dt>
          <dd className={`tabular-nums ${row.strong ? "font-semibold text-ink" : "font-medium text-ink"}`}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function NoFeeNote() {
  return (
    <p className="mt-2 flex items-center justify-end gap-1 text-sm text-teal-900/45">
      Sin comisión
      <InfoDot />
    </p>
  );
}

export function BoliviaFlag() {
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
      <rect width="64" height="22" fill="#D52B1E" />
      <rect y="21" width="64" height="22" fill="#F9E300" />
      <rect y="42" width="64" height="22" fill="#007934" />
    </svg>
  );
}

export function UnitedStatesFlag() {
  const stripe = 64 / 13;
  const cantonHeight = stripe * 7;
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
      {Array.from({ length: 13 }, (_, index) => (
        <rect key={index} y={index * stripe} width="64" height={stripe + 0.2} fill={index % 2 ? "#FFFFFF" : "#B22234"} />
      ))}
      <rect width="28" height={cantonHeight} fill="#3C3B6E" />
      {flagStars(cantonHeight)}
    </svg>
  );
}

function flagStars(cantonHeight: number) {
  const nodes = [];
  for (let row = 0; row < 6; row += 1) {
    const count = row % 2 === 0 ? 5 : 4;
    for (let col = 0; col < count; col += 1) {
      const x = (row % 2 === 0 ? 2.7 : 5.2) + col * 5;
      const y = 2.4 + (row * (cantonHeight - 4.8)) / 5;
      nodes.push(<circle key={`${row}-${col}`} cx={x} cy={y} r="0.9" fill="#fff" />);
    }
  }
  return nodes;
}

export function UsdcMark() {
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="#2775CA" />
      <path
        d="M41 24.6c0-4.8-3.8-7.6-9-7.6s-8.8 2.9-8.8 7c0 8.7 17.8 4.6 17.8 13.8 0 4.6-3.7 7.7-8.9 7.7-5.6 0-9.1-3.2-9.1-7.7"
        fill="none"
        stroke="#fff"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path d="M27.4 14.2v35.6M36.6 14.2v35.6" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function TrendIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 16.5 9.2 11l3.3 3.2L20 7" />
      <path d="M14.5 7H20v5.5" />
    </svg>
  );
}

function ArrowDown() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14" />
      <path d="M6.5 13.5 12 19l5.5-5.5" />
    </svg>
  );
}

function InfoDot() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 9.1V14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10" cy="6.4" r="0.9" fill="currentColor" />
    </svg>
  );
}
