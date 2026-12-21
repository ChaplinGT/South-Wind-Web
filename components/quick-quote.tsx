"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CurrencyGlyph, QuoteCard } from "@/components/quote-card";
import {
  bridgeClientPercent,
  bridgeRails,
  clientFeeUsd,
  mesaRails,
  type BridgeRailId,
  type MesaRail,
  type QuoteOperation,
  type QuotePricing,
} from "@/lib/quote-fees";
import { binanceLiveStatusLabel, type LiveBinanceQuote } from "@/lib/binance-p2p";
import {
  MAX_ADJUSTMENT,
  MIN_ADJUSTMENT,
  clampAdjustment,
  DEFAULT_QUOTE_ADJUSTMENT,
  formatBobAmount,
  formatPercentInput,
  formatRate,
  formatRateInput,
  formatUsdAmount,
  parseDecimal,
  presentClientQuote,
  quoteSeedWithBinance,
  type AmountSide,
  type QuoteCurrency,
  type QuoteDirection,
  type QuoteSeed,
} from "@/lib/quick-quote";

const nudges = [-0.5, -0.1, -0.05, 0.05, 0.1, 0.5];

export function QuickQuote({ seed, pricing }: { seed: QuoteSeed; pricing: QuotePricing }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [currency, setCurrency] = useState<QuoteCurrency>("usdc");
  const [side, setSide] = useState<AmountSide>("foreign");
  const [direction, setDirection] = useState<QuoteDirection>("bob-to-foreign");
  const [showRate, setShowRate] = useState(true);
  const [showNoFee, setShowNoFee] = useState(true);
  const [operation, setOperation] = useState<QuoteOperation>("zelle");
  const [mesaRail, setMesaRail] = useState<MesaRail>("ach");
  const [mesaFeeText, setMesaFeeText] = useState(String(mesaRails()[0].fixedUsd));
  const [bridgeRail, setBridgeRail] = useState<BridgeRailId>("ach");
  const [bridgeFixedText, setBridgeFixedText] = useState(pricing.achFixedUsd.toFixed(2));
  const [sendPercentText, setSendPercentText] = useState(formatPercentInput(pricing.sendFeePercent));
  const [surchargeText, setSurchargeText] = useState(formatPercentInput(pricing.walletSurchargePercent));
  const [ownWallet, setOwnWallet] = useState(true);
  const [showFeeLine, setShowFeeLine] = useState(true);
  const [amountText, setAmountText] = useState("1814.38");
  const [rateText, setRateText] = useState(formatRateInput(seed.rate));
  const [adjustText, setAdjustText] = useState(formatPercentInput(DEFAULT_QUOTE_ADJUSTMENT));
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<"png" | "copy" | null>(null);
  const [quoteSeed, setQuoteSeed] = useState(seed);
  const [binanceStatus, setBinanceStatus] = useState<LiveBinanceQuote | null>(null);
  const [binanceLoading, setBinanceLoading] = useState(true);
  const rateEditedRef = useRef(false);
  const seedRef = useRef(seed);
  seedRef.current = quoteSeed;

  const unit = currency === "usdc" ? "USDC" : "USD";
  const amount = amountText.trim() ? parseDecimal(amountText) : null;
  const base = rateText.trim() ? parseDecimal(rateText) : null;
  const adjustment = readAdjustment(adjustText);
  const bridgeChoices = bridgeRails(pricing);
  const mesaChoices = mesaRails();
  const quoteInput = {
    amount,
    side,
    baseRate: base,
    adjustmentPercent: adjustment.value,
    currency,
    direction,
    showRate,
  };
  const principal = presentClientQuote({ ...quoteInput, showNoFee: false });
  const fee = operationFee({
    operation,
    mesaRail,
    mesaFeeText,
    bridgeFixedText,
    sendPercentText,
    surchargeText,
    ownWallet,
    principalUsd: principal.usd,
    mesaChoices,
    bridgeChoices,
    bridgeRail,
  });
  const presented = presentClientQuote({
    ...quoteInput,
    showNoFee: operation === "zelle" && showNoFee,
    feeUsd: fee.usd ?? undefined,
    showFeeLine: operation !== "zelle" && showFeeLine,
  });
  const amountInvalid = amountText.trim() !== "" && amount === null;
  const rateInvalid = rateText.trim() === "" || base === null || base <= 0;
  const adjustmentInvalid = adjustment.value === null;
  const adjustmentLimited = adjustment.limited;
  const matchedPreset = quoteSeed.presets.find((preset) => base !== null && Math.abs(preset.rate - base) < 0.00005);
  const sliderValue = adjustment.value === null ? 0 : Math.min(MAX_ADJUSTMENT, Math.max(MIN_ADJUSTMENT, adjustment.value));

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

  async function refreshBinanceLive() {
    setBinanceLoading(true);
    try {
      const response = await fetch("/api/admin/fx/binance-live", { cache: "no-store" });
      if (!response.ok) throw new Error("binance");
      const quote = (await response.json()) as LiveBinanceQuote;
      setBinanceStatus(quote);
      setQuoteSeed((current) => quoteSeedWithBinance(current, quote.binanceCompra, quote.binanceVenta));
      if (!rateEditedRef.current) {
        const next = quoteSeedWithBinance(seedRef.current, quote.binanceCompra, quote.binanceVenta);
        setRateText(formatRateInput(next.rate));
      }
    } catch {
      setBinanceStatus((current) => current ?? {
        binanceCompra: seedRef.current.presets.find((preset) => preset.id === "binance-compra")?.rate ?? null,
        binanceVenta: seedRef.current.presets.find((preset) => preset.id === "binance-venta")?.rate ?? null,
        source: "saved",
        at: "",
        savedAt: null,
      });
    } finally {
      setBinanceLoading(false);
    }
  }

  useEffect(() => {
    void refreshBinanceLive();
  }, []);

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
              <p className="label">Operación</p>
              <Segmented
                value={operation}
                onChange={setOperation}
                options={[
                  { value: "zelle", label: "Zelle" },
                  { value: "mesa", label: "Mesa de dinero" },
                  { value: "bridge", label: "Bridge" },
                ]}
              />
            </div>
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
              <p className="label mt-4">Moneda en la tarjeta</p>
              <Segmented
                value={currency}
                onChange={setCurrency}
                options={[
                  { value: "usdc", label: "USDC", glyph: <CurrencyGlyph kind="usdc" /> },
                  { value: "usd", label: "USD", glyph: <CurrencyGlyph kind="usd" /> },
                ]}
              />
              <p className="label mt-4">Dirección</p>
              <Segmented
                value={direction}
                onChange={setDirection}
                options={[
                  { value: "bob-to-foreign", label: "Deposita en Bs" },
                  { value: "foreign-to-bob", label: `Deposita en ${unit}` },
                ]}
              />
            </div>

            <div>
              <label className="block">
                <span className="label">Tipo de cambio</span>
                <span className="relative block max-w-xs">
                  <input
                    className="input pr-12 tabular-nums"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="12,16"
                    value={rateText}
                    aria-invalid={rateInvalid}
                    onChange={(event) => {
                      rateEditedRef.current = true;
                      setRateText(event.target.value);
                    }}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-teal-900/50">Bs</span>
                </span>
              </label>
              {rateInvalid ? <p className="error-text">Ingrese un tipo de cambio mayor que cero.</p> : null}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {quoteSeed.presets.map((preset) => {
                  const active = matchedPreset?.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ${active ? "bg-teal-800 text-white" : "bg-white text-teal-900 ring-1 ring-teal-200 hover:bg-teal-50"}`}
                      onClick={() => {
                        rateEditedRef.current = true;
                        setRateText(formatRateInput(preset.rate));
                      }}
                    >
                      {preset.label} {formatRate(preset.rate)}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-teal-800 ring-1 ring-teal-200 hover:bg-teal-50 disabled:opacity-60"
                  onClick={() => void refreshBinanceLive()}
                  disabled={binanceLoading}
                >
                  {binanceLoading ? "Actualizando…" : "Actualizar"}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-teal-900/50" data-testid="binance-live-status">
                {binanceLiveStatusLabel(binanceStatus, binanceLoading)}
              </p>
              <p className="help">
                {matchedPreset
                  ? `${matchedPreset.label}${quoteSeed.asOf ? ` · ${quoteSeed.asOf}` : ""}. Puede cambiarlo; no se guarda.`
                  : base !== null && Math.abs(base - quoteSeed.rate) < 0.00005 && quoteSeed.source === "Referencia inicial"
                    ? "No hay Binance compra ni TCO. El valor inicial es 12,16 y puede cambiarlo."
                    : "Valor editado para esta cotización. No se guarda."}
              </p>
              <div className="mt-3">
                <CheckRow checked={showRate} onChange={setShowRate}>
                  Mostrar la línea del tipo de cambio (1 {unit} = … Bs)
                </CheckRow>
              </div>
            </div>

            <div>
              <p className="label">Ajustes sobre tipo de cambio</p>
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
                min={MIN_ADJUSTMENT}
                max={MAX_ADJUSTMENT}
                step={0.05}
                value={sliderValue}
                aria-label="Ajuste porcentual"
                onChange={(event) => setAdjustText(formatPercentInput(Number(event.target.value)))}
              />
              <div className="mt-1 flex justify-between text-[11px] text-teal-900/45">
                <span>-3 %</span>
                <span>0</span>
                <span>+3 %</span>
              </div>
              {adjustmentInvalid ? <p className="error-text">Ingrese un porcentaje válido.</p> : null}
              {adjustmentLimited ? <p className="error-text">El ajuste va de −3 % a 3 %. Se aplicó el límite.</p> : null}
              <div className="mt-3 rounded-2xl bg-teal-50 px-3 py-2.5 text-sm">
                <p className="font-semibold text-teal-950">
                  Tipo de cambio final: {presented.finalRate === null ? "—" : `${formatRate(presented.finalRate)} Bs`}
                </p>
                <p className="text-teal-900/70">En la tarjeta solo puede salir este número. El porcentaje y la base no.</p>
              </div>
            </div>

            <div>
              <p className="label">Comisión</p>
              {operation === "zelle" ? (
                <div className="space-y-2 text-sm">
                  <p className="text-teal-900/70">Sin comisión.</p>
                  <CheckRow checked={showNoFee} onChange={setShowNoFee}>
                    Mostrar la etiqueta Sin comisión
                  </CheckRow>
                </div>
              ) : null}
              {operation === "mesa" ? (
                <div className="space-y-3">
                  <Segmented
                    value={mesaRail}
                    onChange={(next) => {
                      setMesaRail(next);
                      const choice = mesaChoices.find((item) => item.id === next);
                      if (choice) setMesaFeeText(String(choice.fixedUsd));
                    }}
                    options={mesaChoices.map((item) => ({ value: item.id as MesaRail, label: item.label }))}
                  />
                  <CheckRow checked={showFeeLine} onChange={setShowFeeLine}>
                    Mostrar monto por TC, comisión y total
                  </CheckRow>
                </div>
              ) : null}
              {operation === "bridge" ? (
                <div className="space-y-3">
                  <Segmented
                    value={bridgeRail}
                    onChange={(next) => {
                      setBridgeRail(next);
                      const choice = bridgeChoices.find((item) => item.id === next);
                      if (choice) setBridgeFixedText(choice.fixedUsd.toFixed(2));
                    }}
                    options={bridgeChoices.map((item) => ({ value: item.id as BridgeRailId, label: item.label }))}
                  />
                  <Segmented
                    value={ownWallet ? "own" : "none"}
                    onChange={(next) => setOwnWallet(next === "own")}
                    options={[
                      { value: "own", label: "Wallet propia" },
                      { value: "none", label: "Sin wallet propia" },
                    ]}
                  />
                  <CheckRow checked={showFeeLine} onChange={setShowFeeLine}>
                    Mostrar monto por TC, comisión y total
                  </CheckRow>
                </div>
              ) : null}
            </div>

            {operation !== "zelle" ? (
              <div>
                <p className="label">Monto de comisión</p>
                {operation === "mesa" ? (
                  <>
                    <FeeField label="Comisión fija (USD)" value={mesaFeeText} onChange={setMesaFeeText} invalid={fee.invalid} />
                    <p className="help">ACH parte de USD 30 y SWIFT de USD 50. Puede cambiarlo para esta operación.</p>
                  </>
                ) : (
                  <div className="space-y-3">
                    <FeeField label="Cargo fijo (USD)" value={bridgeFixedText} onChange={setBridgeFixedText} invalid={fee.invalid} />
                    <label className="block max-w-xs">
                      <span className="label">Comisión de envío (%)</span>
                      <input className="input tabular-nums" inputMode="decimal" value={sendPercentText} onChange={(event) => setSendPercentText(event.target.value)} />
                    </label>
                    <label className="block max-w-xs">
                      <span className="label">Recargo de wallet (%)</span>
                      <input className="input tabular-nums" inputMode="decimal" value={surchargeText} onChange={(event) => setSurchargeText(event.target.value)} disabled={!ownWallet} />
                    </label>
                    <p className="help">
                      Precargado del portal: {formatPercentInput(pricing.sendFeePercent)} % de envío
                      {ownWallet ? ` más ${formatPercentInput(pricing.walletSurchargePercent)} % con wallet propia` : ". Sin wallet propia ese recargo no se cobra"}. El costo interno de Bridge no entra en la tarjeta.
                    </p>
                  </div>
                )}
                <p className="mt-3 text-sm font-semibold text-teal-950">
                  Comisión resultante: {presented.feeUsd > 0 ? `${formatUsdAmount(presented.feeUsd)} · ${formatBobAmount(presented.feeBob)} Bs` : "—"}
                </p>
                {fee.detail ? <p className="help">{fee.detail} Este porcentaje no sale en la tarjeta.</p> : null}
              </div>
            ) : null}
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

function operationFee(input: {
  operation: QuoteOperation;
  mesaRail: MesaRail;
  mesaFeeText: string;
  bridgeFixedText: string;
  sendPercentText: string;
  surchargeText: string;
  ownWallet: boolean;
  principalUsd: number | null;
  mesaChoices: { id: string; feeTitle: string }[];
  bridgeChoices: { id: string; feeTitle: string }[];
  bridgeRail: string;
}): { usd: number | null; label: string | null; invalid: boolean; detail: string | null } {
  if (input.operation === "zelle") return { usd: null, label: null, invalid: false, detail: null };
  if (input.operation === "mesa") {
    const parsed = parseDecimal(input.mesaFeeText);
    const choice = input.mesaChoices.find((item) => item.id === input.mesaRail) ?? input.mesaChoices[0];
    if (parsed === null || parsed < 0) return { usd: null, label: choice?.feeTitle ?? "Comisión", invalid: input.mesaFeeText.trim() !== "", detail: null };
    return { usd: parsed, label: choice?.feeTitle ?? "Comisión", invalid: false, detail: null };
  }
  const fixed = parseDecimal(input.bridgeFixedText);
  const send = parseDecimal(input.sendPercentText);
  const surcharge = input.ownWallet ? parseDecimal(input.surchargeText) : 0;
  const invalid = fixed === null || fixed < 0 || send === null || send < 0 || surcharge === null || surcharge < 0;
  if (invalid || input.principalUsd === null) {
    return { usd: null, label: null, invalid, detail: null };
  }
  const percent = bridgeClientPercent(send, surcharge ?? 0, input.ownWallet);
  const usd = clientFeeUsd(input.principalUsd, percent, fixed);
  const choice = input.bridgeChoices.find((item) => item.id === input.bridgeRail) ?? input.bridgeChoices[0];
  const detail = `Compuesta por ${formatPercentInput(percent)} % más USD ${fixed.toFixed(2)}.`;
  return { usd, label: choice?.feeTitle ?? "Comisión de envío", invalid: false, detail };
}

function FeeField({
  label,
  value,
  onChange,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}) {
  return (
    <label className="mt-2 block max-w-xs">
      <span className="label">{label}</span>
      <input className="input tabular-nums" inputMode="decimal" value={value} aria-invalid={invalid} onChange={(event) => onChange(event.target.value)} />
      {invalid ? <p className="error-text">Ingrese un monto válido.</p> : null}
    </label>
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
