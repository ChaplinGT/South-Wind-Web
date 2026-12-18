export const OPERATION_STAGES = ["confirmado", "enviado", "acreditado"] as const;

export type OperationStage = (typeof OPERATION_STAGES)[number];

export const stageLabel: Record<OperationStage, string> = {
  confirmado: "Confirmado",
  enviado: "Enviado",
  acreditado: "Acreditado",
};

export type StageClock = {
  confirmedAt: Date | null;
  sentAt: Date | null;
  creditedAt: Date | null;
};

export type StageMoments = {
  confirmado?: Date;
  enviado?: Date;
  acreditado?: Date;
};

const clockKey: Record<OperationStage, keyof StageClock> = {
  confirmado: "confirmedAt",
  enviado: "sentAt",
  acreditado: "creditedAt",
};

export function stageIndex(stage: OperationStage): number {
  return OPERATION_STAGES.indexOf(stage);
}

export function isOperationStage(value: string): value is OperationStage {
  return (OPERATION_STAGES as readonly string[]).includes(value);
}

export function highestReached(clock: StageClock): OperationStage | null {
  if (clock.creditedAt) return "acreditado";
  if (clock.sentAt) return "enviado";
  if (clock.confirmedAt) return "confirmado";
  return null;
}

export function stageName(clock: StageClock): string {
  return highestReached(clock) ?? "pendiente";
}

/** Estados de una transferencia Bridge que ya significan un hito para el cliente. */
export function stageFromBridgeState(state: string): OperationStage | null {
  if (state === "payment_processed") return "acreditado";
  if (state === "payment_submitted") return "enviado";
  if (state === "funds_received" || state === "in_review") return "confirmado";
  return null;
}

/** Estados internos de orden y liquidación. Pendiente no adelanta solo. */
export function stageFromWorkflowStatus(status: string): OperationStage | null {
  if (status === "pagado" || status === "acreditado") return "acreditado";
  if (status === "en_proceso") return "enviado";
  if (status === "confirmado") return "confirmado";
  return null;
}

/** Una orden o liquidación ya registrada queda al menos confirmada. */
export function targetForBookedStatus(status: string): OperationStage {
  return stageFromWorkflowStatus(status) ?? "confirmado";
}

export function liveMoments(at: Date): StageMoments {
  return { confirmado: at, enviado: at, acreditado: at };
}

/** Fechas históricas en orden: un hito posterior no puede quedar antes que el anterior. */
export function historicalMoments(
  record: { createdAt: Date; updatedAt: Date; settledAt?: Date | null },
  now: Date,
  live: boolean,
): StageMoments {
  const confirmed = record.createdAt;
  const credited = record.settledAt ?? (live ? now : record.updatedAt);
  const sentRaw = live ? now : record.updatedAt;
  const sent = sentRaw < confirmed ? confirmed : sentRaw > credited ? credited : sentRaw;
  const creditedAt = credited < sent ? sent : credited;
  return { confirmado: confirmed, enviado: sent, acreditado: creditedAt };
}

export function monotonicClock(clock: StageClock): StageClock {
  const confirmedAt = clock.confirmedAt;
  let sentAt = clock.sentAt;
  let creditedAt = clock.creditedAt;
  if (confirmedAt && sentAt && sentAt < confirmedAt) sentAt = confirmedAt;
  if (confirmedAt && creditedAt && creditedAt < confirmedAt) creditedAt = confirmedAt;
  if (sentAt && creditedAt && sentAt > creditedAt) sentAt = creditedAt;
  return { confirmedAt, sentAt, creditedAt };
}

export function planStageChange(
  clock: StageClock,
  target: OperationStage,
  moments: StageMoments,
  mode: "advance" | "restamp",
): { clock: StageClock; reached: OperationStage[]; blocked: boolean } {
  const current = highestReached(clock);
  if (current && stageIndex(current) > stageIndex(target)) {
    return { clock, reached: [], blocked: true };
  }
  const next: StageClock = { ...clock };
  const reached: OperationStage[] = [];
  for (const stage of OPERATION_STAGES) {
    if (stageIndex(stage) > stageIndex(target)) break;
    const key = clockKey[stage];
    if (!clock[key]) {
      next[key] = moments[stage] ?? new Date();
      reached.push(stage);
    } else if (mode === "restamp" && stage === target) {
      next[key] = moments[stage] ?? new Date();
      reached.push(stage);
    }
  }
  return { clock: next, reached, blocked: false };
}
