import { Prisma } from "@prisma/client";
import { audit } from "../audit";
import { prisma } from "../db";
import { AppError } from "../errors";
import { buildNotice } from "./copy";
import { deliverNoticeEmail } from "./mail";
import {
  snapshotFromConversion,
  snapshotFromLiquidacion,
  snapshotFromOrder,
  snapshotFromTransfer,
  type OperationSnapshot,
} from "./snapshot";
import {
  highestReached,
  historicalMoments,
  liveMoments,
  monotonicClock,
  planStageChange,
  stageFromBridgeState,
  stageName,
  targetForBookedStatus,
  type OperationStage,
  type StageClock,
  type StageMoments,
} from "./stages";

type SyncOptions = {
  notify: boolean;
  mode?: "advance" | "restamp";
  targetOverride?: OperationStage;
  moments?: StageMoments;
  throwIfBlocked?: boolean;
  actorId?: string | null;
  ip?: string | null;
  auditChange?: boolean;
};

function clockOf(row: { confirmedAt: Date | null; sentAt: Date | null; creditedAt: Date | null } | null): StageClock {
  return {
    confirmedAt: row?.confirmedAt ?? null,
    sentAt: row?.sentAt ?? null,
    creditedAt: row?.creditedAt ?? null,
  };
}

function atFor(clock: StageClock, stage: OperationStage): Date {
  if (stage === "confirmado") return clock.confirmedAt ?? new Date();
  if (stage === "enviado") return clock.sentAt ?? new Date();
  return clock.creditedAt ?? new Date();
}

function momentsFor(
  record: { createdAt: Date; updatedAt: Date; settledAt?: Date | null },
  notify: boolean,
  now: Date,
): StageMoments {
  return historicalMoments(record, now, notify);
}

function isUnique(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function applyOperation(input: SyncOptions & {
  snapshot: OperationSnapshot;
  sourceType: string;
  sourceId: string;
  companyId: string;
  companyEmail: string;
  target: OperationStage | null;
  record: { createdAt: Date; updatedAt: Date; settledAt?: Date | null };
}) {
  const now = new Date();
  const existing = await prisma.clientOperation.findUnique({
    where: { sourceType_sourceId: { sourceType: input.sourceType, sourceId: input.sourceId } },
  });
  const current = monotonicClock(clockOf(existing));
  const mode = input.mode ?? "advance";
  let next = current;
  let reached: OperationStage[] = [];
  if (input.target) {
    const moments = input.moments ?? (input.targetOverride ? liveMoments(now) : momentsFor(input.record, input.notify, now));
    const planned = planStageChange(current, input.target, moments, mode);
    if (planned.blocked) {
      if (input.throwIfBlocked) {
        throw new AppError("La etapa ya superó ese punto. Elija la etapa actual o una posterior.", 422);
      }
    } else {
      next = monotonicClock(planned.clock);
      reached = planned.reached;
    }
  }
  next = monotonicClock(next);

  const data = {
    reference: input.snapshot.reference,
    clientName: input.snapshot.clientName,
    clientNit: input.snapshot.clientNit,
    beneficiaryName: input.snapshot.beneficiaryName,
    destinationLabel: input.snapshot.destinationLabel,
    railLabel: input.snapshot.railLabel,
    depositedAmount: input.snapshot.depositedAmount,
    depositedCurrency: input.snapshot.depositedCurrency,
    receivedAmount: input.snapshot.receivedAmount,
    receivedCurrency: input.snapshot.receivedCurrency,
    finalRateLabel: input.snapshot.finalRateLabel,
    clientFeeLabel: input.snapshot.clientFeeLabel,
    stage: stageName(next),
    confirmedAt: next.confirmedAt,
    sentAt: next.sentAt,
    creditedAt: next.creditedAt,
  };

  const saved = await prisma.clientOperation.upsert({
    where: { sourceType_sourceId: { sourceType: input.sourceType, sourceId: input.sourceId } },
    create: { companyId: input.companyId, sourceType: input.sourceType, sourceId: input.sourceId, ...data },
    update: data,
  });

  if (input.notify) {
    for (const stage of reached) {
      const copy = buildNotice({
        reference: saved.reference,
        stage,
        at: atFor(next, stage),
        clientName: saved.clientName,
        beneficiaryName: saved.beneficiaryName,
        destinationLabel: saved.destinationLabel,
        railLabel: saved.railLabel,
        depositedAmount: saved.depositedAmount,
        depositedCurrency: saved.depositedCurrency,
        receivedAmount: saved.receivedAmount,
        receivedCurrency: saved.receivedCurrency,
        finalRateLabel: saved.finalRateLabel,
        clientFeeLabel: saved.clientFeeLabel,
      });
      const prior = await prisma.clientNotice.findUnique({
        where: { operationId_stage: { operationId: saved.id, stage } },
      });
      let noticeId = prior?.id ?? null;
      let emailedAt = prior?.emailedAt ?? null;
      if (!prior) {
        try {
          const created = await prisma.clientNotice.create({
            data: { companyId: saved.companyId, operationId: saved.id, stage, title: copy.title, body: copy.body },
          });
          noticeId = created.id;
          emailedAt = null;
        } catch (error) {
          if (!isUnique(error)) throw error;
        }
      } else if (mode === "restamp") {
        const updated = await prisma.clientNotice.update({
          where: { id: prior.id },
          data: { title: copy.title, body: copy.body, readAt: null },
        });
        noticeId = updated.id;
        emailedAt = updated.emailedAt;
      }
      if (noticeId && !emailedAt && input.companyEmail) {
        const result = await deliverNoticeEmail({ to: input.companyEmail, subject: copy.title, text: copy.body });
        if (result.sent) {
          await prisma.clientNotice.update({ where: { id: noticeId }, data: { emailedAt: new Date() } });
        }
      }
    }
  }

  if (input.auditChange && reached.length) {
    await audit({
      actorId: input.actorId,
      companyId: saved.companyId,
      action: "operation.stage",
      entityType: "client_operation",
      entityId: saved.id,
      ip: input.ip,
      metadata: { stage: saved.stage, reference: saved.reference },
    });
  }
  return saved;
}

type TransferRow = {
  id: string;
  companyId: string;
  reference: string;
  amount: string;
  developerFee: string;
  totalDebit: string;
  currency: string;
  rail: string;
  beneficiaryName: string;
  responseJson: string;
  state: string;
  createdAt: Date;
  updatedAt: Date;
  settledAt: Date | null;
  company: { legalName: string; nit: string | null; email: string };
};

export async function syncTransferOperation(transferId: string, options: SyncOptions) {
  const transfer = await prisma.transfer.findUnique({ where: { id: transferId }, include: { company: true } });
  if (!transfer) return null;
  return applyTransfer(transfer, options);
}

async function applyTransfer(transfer: TransferRow, options: SyncOptions) {
  const target = options.targetOverride ?? stageFromBridgeState(transfer.state);
  return applyOperation({
    ...options,
    snapshot: snapshotFromTransfer(transfer),
    sourceType: "transfer",
    sourceId: transfer.id,
    companyId: transfer.companyId,
    companyEmail: transfer.company.email,
    target,
    record: transfer,
  });
}

type OrderRow = {
  id: string;
  companyId: string;
  reference: string | null;
  kind: string;
  bobAmount: string;
  rate: string;
  usdcAmount: string;
  feePercent: string;
  fixedFeeUsd: string | null;
  fixedFeeBob: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  company: { legalName: string; nit: string | null; email: string };
  beneficiary: { nickname: string; accountOwnerName: string; rail: string; bankName: string };
};

export async function syncOrderOperation(orderId: string, options: SyncOptions) {
  const order = await prisma.paymentOrder.findUnique({
    where: { id: orderId },
    include: { company: true, beneficiary: true },
  });
  if (!order) return null;
  return applyOrder(order, options);
}

async function applyOrder(order: OrderRow, options: SyncOptions) {
  return applyOperation({
    ...options,
    snapshot: snapshotFromOrder(order),
    sourceType: "payment_order",
    sourceId: order.id,
    companyId: order.companyId,
    companyEmail: order.company.email,
    target: options.targetOverride ?? targetForBookedStatus(order.status),
    record: order,
  });
}

type LiquidacionRow = {
  id: string;
  companyId: string;
  reference: string | null;
  usdcAmount: string;
  fixedFeeUsd: string | null;
  rate: string | null;
  bobAmount: string | null;
  status: string;
  bolivianAccountId: string | null;
  createdAt: Date;
  updatedAt: Date;
  company: { legalName: string; nit: string | null; email: string };
};

export async function syncLiquidacionOperation(id: string, options: SyncOptions) {
  const row = await prisma.liquidacionBob.findUnique({ where: { id }, include: { company: true } });
  if (!row) return null;
  const bank = row.bolivianAccountId
    ? await prisma.bolivianAccount.findUnique({ where: { id: row.bolivianAccountId } })
    : await prisma.bolivianAccount.findFirst({ where: { companyId: row.companyId, isDefault: true } });
  return applyLiquidacion(row, bank, options);
}

async function applyLiquidacion(
  row: LiquidacionRow,
  bank: { bankName: string; accountHolder: string; accountNumber: string } | null,
  options: SyncOptions,
) {
  return applyOperation({
    ...options,
    snapshot: snapshotFromLiquidacion({ ...row, bank }),
    sourceType: "liquidacion",
    sourceId: row.id,
    companyId: row.companyId,
    companyEmail: row.company.email,
    target: options.targetOverride ?? targetForBookedStatus(row.status),
    record: row,
  });
}

type ConversionRow = {
  id: string;
  companyId: string;
  reference: string | null;
  direction: string;
  amount: string;
  sourceCurrency: string;
  targetCurrency: string;
  bankSnapshot: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  company: { legalName: string; nit: string | null; email: string };
};

export async function syncConversionOperation(id: string, options: SyncOptions) {
  const row = await prisma.conversionRequest.findUnique({ where: { id }, include: { company: true } });
  if (!row) return null;
  const ledger = await prisma.ledgerEntry.findFirst({ where: { conversionId: row.id, kind: "conversion_in" } });
  return applyConversion(row, ledger?.credit && ledger.credit !== "0.00" ? ledger.credit : null, options);
}

async function applyConversion(row: ConversionRow, receivedAmount: string | null, options: SyncOptions) {
  return applyOperation({
    ...options,
    snapshot: snapshotFromConversion({ ...row, receivedAmount }),
    sourceType: "conversion",
    sourceId: row.id,
    companyId: row.companyId,
    companyEmail: row.company.email,
    target: options.targetOverride ?? targetForBookedStatus(row.status),
    record: row,
  });
}

export async function reconcileOperations(companyId?: string) {
  const where = companyId ? { companyId } : {};
  const [transfers, orders, liquidaciones, conversions, credits] = await Promise.all([
    prisma.transfer.findMany({ where, include: { company: true } }),
    prisma.paymentOrder.findMany({ where, include: { company: true, beneficiary: true } }),
    prisma.liquidacionBob.findMany({ where, include: { company: true } }),
    prisma.conversionRequest.findMany({ where, include: { company: true } }),
    prisma.ledgerEntry.findMany({ where: { ...where, kind: "conversion_in" } }),
  ]);
  const banks = await prisma.bolivianAccount.findMany({ where: companyId ? { companyId } : {} });
  for (const transfer of transfers) {
    await applyTransfer(transfer, { notify: false });
  }
  for (const order of orders) {
    await applyOrder(order, { notify: false });
  }
  for (const row of liquidaciones) {
    const bank =
      banks.find((item) => item.id === row.bolivianAccountId) ??
      banks.find((item) => item.companyId === row.companyId && item.isDefault) ??
      banks.find((item) => item.companyId === row.companyId) ??
      null;
    await applyLiquidacion(row, bank, { notify: false });
  }
  for (const row of conversions) {
    const credit = credits.find((entry) => entry.conversionId === row.id && entry.credit !== "0.00");
    await applyConversion(row, credit?.credit ?? null, { notify: false });
  }
}

export async function listOperations(companyId?: string) {
  await reconcileOperations(companyId);
  return prisma.clientOperation.findMany({
    where: companyId ? { companyId } : undefined,
    include: { notices: { orderBy: { createdAt: "desc" } } },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getVisibleOperation(id: string, session: { role: string; companyId: string | null }) {
  const operation = await prisma.clientOperation.findUnique({
    where: { id },
    include: { company: true, notices: { orderBy: { createdAt: "desc" } } },
  });
  if (!operation) return null;
  if (session.role !== "admin" && operation.companyId !== session.companyId) return null;
  return operation;
}

export async function setOperationStage(input: {
  id: string;
  stage: OperationStage;
  actorId: string;
  ip?: string | null;
}) {
  const operation = await prisma.clientOperation.findUnique({ where: { id: input.id } });
  if (!operation) throw new AppError("No encontramos la operación.", 404);
  const options: SyncOptions = {
    notify: true,
    mode: "restamp",
    targetOverride: input.stage,
    moments: liveMoments(new Date()),
    throwIfBlocked: true,
    actorId: input.actorId,
    ip: input.ip,
    auditChange: true,
  };
  if (operation.sourceType === "transfer") return syncTransferOperation(operation.sourceId, options);
  if (operation.sourceType === "payment_order") return syncOrderOperation(operation.sourceId, options);
  if (operation.sourceType === "liquidacion") return syncLiquidacionOperation(operation.sourceId, options);
  if (operation.sourceType === "conversion") return syncConversionOperation(operation.sourceId, options);
  throw new AppError("No encontramos la operación.", 404);
}

export async function markNoticeRead(id: string, companyId: string) {
  const notice = await prisma.clientNotice.findFirst({ where: { id, companyId } });
  if (!notice) throw new AppError("No encontramos el aviso.", 404);
  if (notice.readAt) return notice;
  return prisma.clientNotice.update({ where: { id }, data: { readAt: new Date() } });
}

export async function markAllNoticesRead(companyId: string) {
  await prisma.clientNotice.updateMany({
    where: { companyId, readAt: null },
    data: { readAt: new Date() },
  });
}

export function operationStage(operation: StageClock): OperationStage | null {
  return highestReached(operation);
}
