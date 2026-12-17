"use client";

import { useRef, useState, type ReactNode } from "react";
import { CurrencyGlyph, QuoteCard } from "@/components/quote-card";
import {
  MAX_ADJUSTMENT,
  MIN_ADJUSTMENT,
  clampAdjustment,
  DEFAULT_QUOTE_ADJUSTMENT,
  formatPercentInput,
  formatRate,
  formatRateInput,
  parseDecimal,
  presentClientQuote,
  type AmountSide,
  type QuoteCurrency,
  type QuoteDirection,
  type QuoteSeed,
} from "@/lib/quick-quote";

const nudges = [-0.5, -0.1, -0.05, 0.05, 0.1, 0.5];

export function QuickQuote({ seed }: { seed: QuoteSeed }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [currency, setCurrency] = useState<QuoteCurrency>("usdc");
  const [side, setSide] = useState<AmountSide>("foreign");
  const [direction, setDirection] = useState<QuoteDirection>("bob-to-foreign");
  const [showRate, setShowRate] = useState(true);
  const [showNoFee, setShowNoFee] = useState(true);
  const [amountText, setAmountText] = useState("1814.38");
  const [rateText, setRateText] = useState(formatRateInput(seed.rate));
  const [adjustText, setAdjustText] = useState(formatPercentInput(DEFAULT_QUOTE_ADJUSTMENT));
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<"png" | "copy" | null>(null);

  const unit = currency === "usdc" ? "USDC" : "USD";
  const amount = amountText.trim() ? parseDecimal(amountText) : null;
  const base = rateText.trim() ? parseDecimal(rateText) : null;
  const adjustment = readAdjustment(adjustText);
  const presented = presentClientQuote({
    amount,
    side,
    baseRate: base,
    adjustmentPercent: adjustment.value,
    currency,
    direction,
    showRate,
    showNoFee,
  });
  const amountInvalid = amountText.trim() !== "" && amount === null;
  const rateInvalid = rateText.trim() === "" || base === null || base <= 0;
  const adjustmentInvalid = adjustment.value === null;
  const adjustmentLimited = adjustment.limited;
  const matchedPreset = seed.presets.find((preset) => base !== null && Math.abs(preset.rate - base) < 0.00005);
  const sliderValue = adjustment.value === null ? 0 : Math.min(10, Math.max(-10, adjustment.value));

  function chooseSide(next: AmountSide) {
    if (next === side) return;
    if (presented.usd !== null && presented.bob !== null) {
      setAmountText((next === "bob" ? presented.bob : presented.usd).toFixed(2));
    }
    setSide(next);
  }

  function nudge(step: number) {
    const current = adjustment.value ?? 0;
    setAdjustText(formatPercentInput(clampAdjustment(current + step)));
  }

  async function downloadPng() {
    const node = cardRef.current;
    if (!node) return;
    setBusy("png");
    setShareNote(null);
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, captureOptions(node));
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = "cotizacion-south-wind.png";
      link.click();
      setShareNote("PNG descargado.");
    } catch {
      setShareNote("No se pudo crear el PNG.");
    } finally {
      setBusy(null);
    }
  }

  async function copyImage() {
    const node = cardRef.current;
    if (!node || typeof ClipboardItem === "undefined") {
      setShareNote("Este navegador no copia imágenes. Descargue el PNG.");
      return;
    }
    setBusy("copy");
    setShareNote(null);
    try {
      const { toBlob } = await import("html-to-image");
      const blob = await toBlob(node, captureOptions(node));
      if (!blob) throw new Error("vacío");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setShareNote("Imagen copiada. Puede pegarla en WhatsApp.");
    } catch {
      setShareNote("No se pudo copiar. Descargue el PNG.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="cotizacion-rapida">
      <div>
        <h2 id="cotizacion-rapida" className="font-display text-3xl">Cotización rápida</h2>
        <p className="mt-1 max-w-2xl text-sm text-teal-900/70">
          Arme la tarjeta y envíela por WhatsApp. El porcentaje y el tipo de cambio base se quedan en estos controles.
        </p>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,440px)]">
        <div className="order-2 space-y-4 lg:order-1">
          <div className="card space-y-5">
            <div>
              <p className="label">Monto</p>
              <Segmented
                value={side}
                onChange={chooseSide}
                options={[
                  { value: "foreign", label: `En ${unit}` },
                  { value: "bob", label: "En Bs" },
                ]}
              />
              <label className="mt-2 block">
                <span className="sr-only">Monto en {side === "bob" ? "bolivianos" : unit}</span>
                <input
                  className="input tabular-nums"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={side === "bob" ? "22062.86" : "1814.38"}
                  value={amountText}
                  aria-invalid={amountInvalid}
                  onChange={(event) => setAmountText(event.target.value)}
                />
              </label>
              {amountInvalid ? <p className="error-text">Ingrese un monto válido.</p> : <p className="help">Por defecto el monto está en {unit}. Puede cambiar a bolivianos.</p>}
            </div>

            <div>
              <label className="block">
                <span className="label">Tipo de cambio base (Bs por 1 {unit})</span>
                <span className="relative block max-w-xs">
                  <input
                    className="input pr-12 tabular-nums"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="12,16"
                    value={rateText}
                    aria-invalid={rateInvalid}
                    onChange={(event) => setRateText(event.target.value)}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-teal-900/50">Bs</span>
                </span>
              </label>
              {rateInvalid ? <p className="error-text">Ingrese un tipo de cambio mayor que cero.</p> : null}
              {seed.presets.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {seed.presets.map((preset) => {
                    const active = matchedPreset?.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ${active ? "bg-teal-800 text-white" : "bg-white text-teal-900 ring-1 ring-teal-200 hover:bg-teal-50"}`}
                        onClick={() => setRateText(formatRateInput(preset.rate))}
                      >
                        {preset.label} {formatRate(preset.rate)}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              <p className="help">
                {matchedPreset
                  ? `${matchedPreset.label}${seed.asOf ? ` · ${seed.asOf}` : ""}. Puede cambiarlo; no se guarda.`
                  : base !== null && Math.abs(base - seed.rate) < 0.00005 && seed.source === "Referencia inicial"
                    ? "No hay Binance compra ni TCO. El valor inicial es 12,16 y puede cambiarlo."
                    : "Valor editado para esta cotización. No se guarda."}
              </p>
            </div>

            <div>
              <p className="label">Ajuste sobre el tipo de cambio</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {nudges.slice(0, 3).map((step) => (
                  <NudgeButton key={step} step={step} onClick={() => nudge(step)} />
                ))}
                <label className="relative">
                  <span className="sr-only">Porcentaje de ajuste</span>
                  <input
                    className="input w-28 pr-8 text-center tabular-nums"
                    inputMode="decimal"
                    autoComplete="off"
                    value={adjustText}
                    aria-invalid={adjustmentInvalid}
                    onChange={(event) => setAdjustText(event.target.value)}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-teal-900/50">%</span>
                </label>
                {nudges.slice(3).map((step) => (
                  <NudgeButton key={step} step={step} onClick={() => nudge(step)} />
                ))}
              </div>
              <input
                className="mt-3 w-full accent-teal-800"
                type="range"
                min={-10}
                max={10}
                step={0.05}
                value={sliderValue}
                aria-label="Ajuste porcentual"
                onChange={(event) => setAdjustText(formatPercentInput(Number(event.target.value)))}
              />
              <div className="mt-1 flex justify-between text-[11px] text-teal-900/45">
                <span>-10 %</span>
                <span>0</span>
                <span>+10 %</span>
              </div>
              {adjustmentInvalid ? <p className="error-text">Ingrese un porcentaje válido.</p> : null}
              {adjustmentLimited ? <p className="error-text">El ajuste va de −50 % a 50 %. Se aplicó el límite.</p> : null}
              <div className="mt-3 rounded-2xl bg-teal-50 px-3 py-2.5 text-sm">
                <p className="font-semibold text-teal-950">
                  Tipo de cambio final: {presented.finalRate === null ? "—" : `${formatRate(presented.finalRate)} Bs`}
                </p>
                <p className="text-teal-900/70">En la tarjeta solo puede salir este número. El porcentaje y la base no.</p>
              </div>
            </div>

            <div>
              <p className="label">Moneda en la tarjeta</p>
              <Segmented
                value={currency}
                onChange={setCurrency}
                options={[
                  { value: "usdc", label: "USDC", glyph: <CurrencyGlyph kind="usdc" /> },
                  { value: "usd", label: "USD", glyph: <CurrencyGlyph kind="usd" /> },
                ]}
              />
            </div>

            <div>
              <p className="label">Presentación</p>
              <div className="space-y-2 text-sm">
                <CheckRow checked={showRate} onChange={setShowRate}>
                  Mostrar la línea del tipo de cambio (1 {unit} = … Bs)
                </CheckRow>
                <CheckRow checked={showNoFee} onChange={setShowNoFee}>
                  Mostrar la etiqueta Sin comisión
                </CheckRow>
              </div>
              <p className="label mt-4">Dirección</p>
              <Segmented
                value={direction}
                onChange={setDirection}
                options={[
                  { value: "bob-to-foreign", label: "Paga en Bs" },
                  { value: "foreign-to-bob", label: `Paga en ${unit}` },
                ]}
              />
            </div>
          </div>
        </div>

        <div className="order-1 lg:order-2">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-teal-800/70">Tarjeta para el cliente</p>
          {/* El marco de captura es solo la tarjeta. Los controles de arriba no entran. */}
          <div ref={cardRef} data-testid="quote-card" className="w-full max-w-[440px] rounded-[32px] bg-[#f3f7f8] p-3 sm:p-4">
            <QuoteCard model={presented.card} />
          </div>
          <div className="mt-3 flex max-w-[440px] flex-wrap items-center gap-2">
            <button className="btn-secondary px-4 py-2 text-xs" type="button" onClick={downloadPng} disabled={busy !== null}>
              {busy === "png" ? "Preparando…" : "Descargar PNG"}
            </button>
            <button className="btn-secondary px-4 py-2 text-xs" type="button" onClick={copyImage} disabled={busy !== null}>
              {busy === "copy" ? "Copiando…" : "Copiar imagen"}
            </button>
          </div>
          <p className="mt-2 max-w-[440px] text-xs text-teal-900/60" role="status">
            {shareNote ?? "La imagen incluye solo la tarjeta, lista para captura o para pegar."}
          </p>
        </div>
      </div>
    </section>
  );
}

function readAdjustment(text: string): { value: number | null; limited: boolean } {
  const trimmed = text.trim();
  if (!trimmed || /^[+-]?[,.]?$/.test(trimmed)) return { value: 0, limited: false };
  const parsed = parseDecimal(trimmed, true);
  if (parsed === null) return { value: null, limited: false };
  return {
    value: clampAdjustment(parsed),
    limited: parsed < MIN_ADJUSTMENT || parsed > MAX_ADJUSTMENT,
  };
}

function captureOptions(node: HTMLElement) {
  return {
    pixelRatio: 3,
    backgroundColor: "#f3f7f8",
    cacheBust: true,
    width: node.offsetWidth,
    height: node.offsetHeight,
  };
}

function NudgeButton({ step, onClick }: { step: number; onClick: () => void }) {
  const label = `${step > 0 ? "+" : "−"}${formatPercentInput(Math.abs(step))}`;
  return (
    <button type="button" className="rounded-full bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-900 ring-1 ring-teal-200 hover:bg-teal-50" onClick={onClick}>
      {label}
    </button>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; glyph?: ReactNode }[];
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold transition ${active ? "bg-teal-800 text-white" : "bg-white text-teal-900 ring-1 ring-teal-200 hover:bg-teal-50"}`}
          >
            {option.glyph}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function CheckRow({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex items-start gap-2">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-teal-800"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}
