-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'CONTRACTOR', 'ENGINEER', 'PM');

-- CreateEnum
CREATE TYPE "RfiStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'SCHEDULED', 'INSPECTED', 'APPROVED', 'REJECTED', 'PARTLY_APPROVED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoadPackage" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startChainage" INTEGER NOT NULL DEFAULT 0,
    "endChainage" INTEGER NOT NULL DEFAULT 20000,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoadPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Layer" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Layer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserPackage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rfi" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "fromChainage" INTEGER NOT NULL,
    "toChainage" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "status" "RfiStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT NOT NULL,
    "engineerId" TEXT,
    "parentRfiId" TEXT,
    "revisionNumber" INTEGER NOT NULL DEFAULT 0,
    "scheduledFor" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "scheduledAt" TIMESTAMP(3),
    "inspectedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "inspectionNotes" TEXT,
    "rejectionReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Rfi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlyPlanEntry" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "plannedKm" DECIMAL(10,3) NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyPlanEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "RoadPackage_code_key" ON "RoadPackage"("code");

-- CreateIndex
CREATE INDEX "RoadPackage_active_idx" ON "RoadPackage"("active");

-- CreateIndex
CREATE UNIQUE INDEX "Layer_code_key" ON "Layer"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Layer_name_key" ON "Layer"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Layer_order_key" ON "Layer"("order");

-- CreateIndex
CREATE INDEX "Layer_active_order_idx" ON "Layer"("active", "order");

-- CreateIndex
CREATE INDEX "UserPackage_packageId_idx" ON "UserPackage"("packageId");

-- CreateIndex
CREATE UNIQUE INDEX "UserPackage_userId_packageId_key" ON "UserPackage"("userId", "packageId");

-- CreateIndex
CREATE UNIQUE INDEX "Rfi_number_key" ON "Rfi"("number");

-- CreateIndex
CREATE INDEX "Rfi_packageId_layerId_fromChainage_toChainage_idx" ON "Rfi"("packageId", "layerId", "fromChainage", "toChainage");

-- CreateIndex
CREATE INDEX "Rfi_packageId_status_idx" ON "Rfi"("packageId", "status");

-- CreateIndex
CREATE INDEX "Rfi_engineerId_status_idx" ON "Rfi"("engineerId", "status");

-- CreateIndex
CREATE INDEX "Rfi_parentRfiId_idx" ON "Rfi"("parentRfiId");

-- CreateIndex
CREATE INDEX "Rfi_createdAt_idx" ON "Rfi"("createdAt");

-- CreateIndex
CREATE INDEX "Rfi_status_submittedAt_idx" ON "Rfi"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx" ON "AuditLog"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "MonthlyPlanEntry_packageId_month_idx" ON "MonthlyPlanEntry"("packageId", "month");

-- CreateIndex
CREATE INDEX "MonthlyPlanEntry_layerId_month_idx" ON "MonthlyPlanEntry"("layerId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlyPlanEntry_packageId_layerId_month_key" ON "MonthlyPlanEntry"("packageId", "layerId", "month");

-- AddForeignKey
ALTER TABLE "UserPackage" ADD CONSTRAINT "UserPackage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPackage" ADD CONSTRAINT "UserPackage_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "RoadPackage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rfi" ADD CONSTRAINT "Rfi_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "RoadPackage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rfi" ADD CONSTRAINT "Rfi_layerId_fkey" FOREIGN KEY ("layerId") REFERENCES "Layer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rfi" ADD CONSTRAINT "Rfi_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rfi" ADD CONSTRAINT "Rfi_engineerId_fkey" FOREIGN KEY ("engineerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rfi" ADD CONSTRAINT "Rfi_parentRfiId_fkey" FOREIGN KEY ("parentRfiId") REFERENCES "Rfi"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyPlanEntry" ADD CONSTRAINT "MonthlyPlanEntry_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "RoadPackage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyPlanEntry" ADD CONSTRAINT "MonthlyPlanEntry_layerId_fkey" FOREIGN KEY ("layerId") REFERENCES "Layer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyPlanEntry" ADD CONSTRAINT "MonthlyPlanEntry_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only: UPDATE and DELETE are forbidden';
END;
$$;

CREATE TRIGGER audit_log_immutable
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW
EXECUTE FUNCTION prevent_audit_log_mutation();