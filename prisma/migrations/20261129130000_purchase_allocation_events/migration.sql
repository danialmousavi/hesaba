CREATE TABLE "PurchaseAllocationEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "allocationId" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "amount" DECIMAL(20,0) NOT NULL CHECK ("amount" > 0),
  "action" TEXT NOT NULL CHECK ("action" = 'REMOVED'),
  "reason" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PurchaseAllocationEvent_organizationId_allocationId_created_idx" ON "PurchaseAllocationEvent"("organizationId", "allocationId", "createdAt");
CREATE INDEX "PurchaseAllocationEvent_organizationId_paymentId_createdAt_idx" ON "PurchaseAllocationEvent"("organizationId", "paymentId", "createdAt");
