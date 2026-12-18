import { describe, expect, it, vi } from "vitest";
import { buildNotice, noticeBodyFor } from "@/lib/operations/copy";
import { deliverNoticeEmail, readMailConfig } from "@/lib/operations/mail";
import { operationReceiptView } from "@/lib/operations/receipt";
import { clientCopyIsSafe, snapshotFromLiquidacion, snapshotFromOrder, snapshotFromTransfer } from "@/lib/operations/snapshot";
import {
  historicalMoments,
  planStageChange,
  stageFromBridgeState,
  stageFromWorkflowStatus,
  targetForBookedStatus,
} from "@/lib/operations/stages";
import { renderOperationReceiptPdf } from "@/lib/statements/pdf";

const at = new Date("2026-12-18T15:30:00.000Z");

describe("etapas de una operación", () => {
  it("traduce los estados de Bridge y no adelanta un pago cancelado", () => {
    expect(stageFromBridgeState("funds_received")).toBe("confirmado");
    expect(stageFromBridgeState("in_review")).toBe("confirmado");
    expect(stageFromBridgeState("payment_submitted")).toBe("enviado");
    expect(stageFromBridgeState("payment_processed")).toBe("acreditado");
    expect(stageFromBridgeState("awaiting_funds")).toBeNull();
    expect(stageFromBridgeState("returned")).toBeNull();
    expect(stageFromWorkflowStatus("en_proceso")).toBe("enviado");
    expect(stageFromWorkflowStatus("pagado")).toBe("acreditado");
    expect(targetForBookedStatus("pendiente")).toBe("confirmado");
  });

  it("completa los hitos anteriores y no retrocede", () => {
    const empty = { confirmedAt: null, sentAt: null, creditedAt: null };
    const jumped = planStageChange(empty, "acreditado", { confirmado: at, enviado: at, acreditado: at }, "advance");
    expect(jumped.blocked).toBe(false);
    expect(jumped.reached).toEqual(["confirmado", "enviado", "acreditado"]);
    expect(jumped.clock.confirmedAt).toEqual(at);

    const later = new Date("2026-12-19T12:00:00.000Z");
    const next = planStageChange(jumped.clock, "enviado", { enviado: later }, "advance");
    expect(next.blocked).toBe(true);
    expect(next.clock.sentAt).toEqual(at);

    const restamped = planStageChange(jumped.clock, "acreditado", { acreditado: later }, "restamp");
    expect(restamped.blocked).toBe(false);
    expect(restamped.reached).toEqual(["acreditado"]);
    expect(restamped.clock.creditedAt).toEqual(later);
    expect(restamped.clock.confirmedAt).toEqual(at);
  });

  it("no deja el envío después de la acreditación cuando solo hay fechas históricas", () => {
    const created = new Date("2026-10-03T16:00:00.000Z");
    const settled = new Date("2026-10-03T16:05:00.000Z");
    const touched = new Date("2026-12-18T14:52:00.000Z");
    const moments = historicalMoments({ createdAt: created, updatedAt: touched, settledAt: settled }, touched, false);
    expect(moments.confirmado).toEqual(created);
    expect(moments.acreditado && moments.enviado && moments.enviado <= moments.acreditado).toBe(true);
    expect(moments.acreditado).toEqual(settled);
  });
});

describe("aviso y comprobante para el cliente", () => {
  const company = { legalName: "Importadora Andina S.R.L.", nit: "1234567017" };

  it("arma el aviso con los hitos y sin márgenes ni costos internos", () => {
    const order = snapshotFromOrder({
      id: "ord_1",
      reference: "ORD-1044",
      kind: "bob",
      bobAmount: "700.00",
      rate: "6.9500",
      usdcAmount: "100.00",
      feePercent: "1.00",
      fixedFeeUsd: "10.00",
      fixedFeeBob: "69.50",
      beneficiary: { nickname: "Proveedor", accountOwnerName: "Casa Norte", rail: "ach", bankName: "Banco Ejemplo" },
      company,
    });
    expect(order.finalRateLabel).toBe("1 USDC = 6.9500 BOB");
    expect(order.depositedAmount).toBe("700.00");
    expect(order.receivedAmount).toBe("99.00");
    expect(order.clientFeeLabel).toMatch(/69[,.]50/);
    expect(order.clientFeeLabel).not.toContain("%");
    expect(JSON.stringify(order)).not.toMatch(/markup|margen|feePercent|developer_fee|base_rate|UIF|High Risk/i);

    const notice = buildNotice({ ...order, stage: "enviado", at });
    expect(notice.body).toContain("Etapa: Enviado");
    expect(notice.body).toContain("ORD-1044");
    expect(notice.body).toContain("Casa Norte");
    expect(notice.body).toContain("Tipo de cambio final: 1 USDC = 6.9500 BOB");
    expect(notice.body).toContain("Los servicios financieros regulados son prestados por Bridge.");
    expect(clientCopyIsSafe(notice.body)).toBe(true);

    const clock = { confirmedAt: at, sentAt: at, creditedAt: null };
    expect(noticeBodyFor({ ...order, ...clock, notices: [] })).toContain("Etapa: Enviado");
  });

  it("no copia el tipo de cambio base ni el margen que vengan en la respuesta de Bridge", () => {
    const snapshot = snapshotFromTransfer({
      id: "tr_1",
      reference: "PAG-9",
      amount: "100.00",
      developerFee: "11.25",
      totalDebit: "111.25",
      currency: "eur",
      rail: "sepa",
      beneficiaryName: "Atelier Nord",
      responseJson: JSON.stringify({
        buy_rate: "0.91",
        markup: "0.10",
        base_rate: "0.90",
        clientInstructions: { fiatAmount: "92.00", fxPerUsd: 0.92, destinationCurrency: "eur" },
      }),
      company,
    });
    const encoded = JSON.stringify(snapshot);
    expect(snapshot.finalRateLabel).toBe("1 USDC = 0.9200 EUR");
    expect(snapshot.depositedAmount).toBe("111.25");
    expect(snapshot.receivedAmount).toBe("92.00");
    expect(snapshot.clientFeeLabel).toMatch(/11[,.]25/);
    expect(encoded).not.toContain("0.90");
    expect(encoded).not.toContain("0.10");
    expect(encoded).not.toMatch(/markup|base_rate|buy_rate|margen/i);
    expect(clientCopyIsSafe(encoded)).toBe(true);
  });

  it("en una liquidación muestra la tasa final y la comisión, no quién la retiene", () => {
    const snapshot = snapshotFromLiquidacion({
      id: "liq_1",
      reference: "LIQ-3",
      usdcAmount: "500.00",
      fixedFeeUsd: "10.00",
      rate: "6.9000",
      bobAmount: "3381.00",
      company,
      bank: { bankName: "Banco Unión", accountHolder: "Importadora Andina", accountNumber: "100200300" },
    });
    expect(snapshot.finalRateLabel).toBe("1 USDC = 6.9000 BOB");
    expect(snapshot.receivedAmount).toBe("3381.00");
    expect(snapshot.clientFeeLabel).toMatch(/10[,.]00/);
    expect(JSON.stringify(snapshot)).not.toMatch(/bridge|portal|bearer|markup/i);
    const view = operationReceiptView({
      ...snapshot,
      confirmedAt: at,
      sentAt: at,
      creditedAt: at,
    }, at);
    expect(view.milestones.map((item) => item.label)).toEqual(["Confirmado", "Enviado", "Acreditado"]);
    expect(view.milestones.every((item) => item.at)).toBe(true);
    expect(view.issuedAtLabel.length).toBeGreaterThan(0);
    expect(clientCopyIsSafe(JSON.stringify(view))).toBe(true);
  });

  it("omite el tipo de cambio cuando la orden no lo tiene", () => {
    const wallet = snapshotFromOrder({
      id: "wal_1",
      reference: null,
      kind: "wallet",
      bobAmount: "0.00",
      rate: "0.0000",
      usdcAmount: "50.00",
      feePercent: "0.00",
      fixedFeeUsd: "10.00",
      fixedFeeBob: null,
      beneficiary: { nickname: "Pago", accountOwnerName: "Casa Norte", rail: "wire", bankName: "Banco" },
      company,
    });
    expect(wallet.finalRateLabel).toBeNull();
    expect(wallet.depositedAmount).toBe("60.00");
    expect(wallet.receivedAmount).toBe("50.00");
    expect(wallet.reference.startsWith("ORD-")).toBe(true);
  });
});

describe("correo del aviso", () => {
  const message = { to: "cliente@empresa.example", subject: "Operación ORD-1: Enviado", text: "Etapa: Enviado" };

  it("no envía nada si el transporte no está configurado", async () => {
    const fetchImpl = vi.fn();
    const result = await deliverNoticeEmail(message, {}, { fetchImpl });
    expect(readMailConfig({})).toBeNull();
    expect(result).toEqual({ sent: false, reason: "not_configured" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("usa Resend solo cuando la clave y el remitente existen, sin devolver el secreto", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const env = { MAIL_FROM: "avisos@southwind.example", RESEND_API_KEY: "re_secreto_de_prueba" };
    const result = await deliverNoticeEmail(message, env, { fetchImpl });
    expect(result).toEqual({ sent: true, reason: "sent" });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(JSON.stringify(result)).not.toContain("re_secreto_de_prueba");
    const call = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe("https://api.resend.com/emails");
    expect(String(call[1].headers && (call[1].headers as Record<string, string>).Authorization)).toContain("re_secreto_de_prueba");
  });

  it("no llama al proveedor si la respuesta falla y tampoco filtra la clave", async () => {
    const fetchImpl = vi.fn(async () => new Response("no", { status: 403 }));
    const result = await deliverNoticeEmail(
      message,
      { MAIL_FROM: "avisos@southwind.example", RESEND_API_KEY: "re_otra_clave" },
      { fetchImpl },
    );
    expect(result).toEqual({ sent: false, reason: "provider_rejected" });
    expect(JSON.stringify(result)).not.toContain("re_otra_clave");
  });
});

describe("pdf del comprobante de operación", () => {
  it("genera un PDF", async () => {
    const view = operationReceiptView({
      reference: "ORD-1044",
      clientName: "Importadora Andina S.R.L.",
      clientNit: "1234567017",
      beneficiaryName: "Casa Norte",
      destinationLabel: "Casa Norte · Banco Ejemplo · ACH Estados Unidos",
      railLabel: "ACH Estados Unidos",
      depositedAmount: "700.00",
      depositedCurrency: "bob",
      receivedAmount: "99.00",
      receivedCurrency: "usdc",
      finalRateLabel: "1 USDC = 6.9500 BOB",
      clientFeeLabel: "69.50 Bs",
      confirmedAt: at,
      sentAt: at,
      creditedAt: null,
    }, at);
    const pdf = await renderOperationReceiptPdf(view);
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
  });
});
