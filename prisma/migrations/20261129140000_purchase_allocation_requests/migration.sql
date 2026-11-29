CREATE TABLE "PurchaseAllocationRequest" (
  "organizationId" TEXT NOT NULL,
  "requestKey" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "amount" DECIMAL(20,0) NOT NULL CHECK ("amount" > 0),
  "allocationId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("organizationId", "requestKey")
);
