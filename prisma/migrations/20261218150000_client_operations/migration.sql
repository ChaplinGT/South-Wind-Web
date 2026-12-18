-- CreateTable
CREATE TABLE "ClientOperation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "clientNit" TEXT,
    "beneficiaryName" TEXT NOT NULL,
    "destinationLabel" TEXT NOT NULL,
    "railLabel" TEXT NOT NULL,
    "depositedAmount" TEXT NOT NULL,
    "depositedCurrency" TEXT NOT NULL,
    "receivedAmount" TEXT NOT NULL,
    "receivedCurrency" TEXT NOT NULL,
    "finalRateLabel" TEXT,
    "clientFeeLabel" TEXT,
    "stage" TEXT NOT NULL DEFAULT 'pendiente',
    "confirmedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "creditedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientOperation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientNotice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "emailedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientNotice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClientOperation_sourceType_sourceId_key" ON "ClientOperation"("sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "ClientOperation_companyId_updatedAt_idx" ON "ClientOperation"("companyId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClientNotice_operationId_stage_key" ON "ClientNotice"("operationId", "stage");

-- CreateIndex
CREATE INDEX "ClientNotice_companyId_createdAt_idx" ON "ClientNotice"("companyId", "createdAt");

-- AddForeignKey
ALTER TABLE "ClientOperation" ADD CONSTRAINT "ClientOperation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientNotice" ADD CONSTRAINT "ClientNotice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientNotice" ADD CONSTRAINT "ClientNotice_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "ClientOperation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
