CREATE TABLE "PurchaseInvoice" (
  "id" TEXT NOT NULL PRIMARY KEY, "organizationId" TEXT NOT NULL, "fiscalYearId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL, "supplierReference" TEXT NOT NULL, "date" DATE NOT NULL,
  "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT', "description" TEXT, "taxAccountId" TEXT,
  "journalEntryId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "PurchaseInvoiceLine" (
  "id" TEXT NOT NULL PRIMARY KEY, "organizationId" TEXT NOT NULL, "invoiceId" TEXT NOT NULL,
  "productId" TEXT NOT NULL, "debitAccountId" TEXT NOT NULL, "position" INTEGER NOT NULL,
  "productName" TEXT NOT NULL, "quantity" DECIMAL(18,3) NOT NULL, "unitPrice" DECIMAL(20,0) NOT NULL,
  "discountAmount" DECIMAL(20,0) NOT NULL DEFAULT 0, "taxAmount" DECIMAL(20,0) NOT NULL DEFAULT 0,
  CONSTRAINT "PurchaseInvoiceLine_amounts_check" CHECK ("quantity" > 0 AND "unitPrice" >= 0 AND "discountAmount" >= 0 AND "taxAmount" >= 0)
);
CREATE TABLE "PurchasePaymentAllocation" (
  "id" TEXT NOT NULL PRIMARY KEY, "organizationId" TEXT NOT NULL, "supplierId" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL, "paymentType" "PaymentType" NOT NULL DEFAULT 'PAYMENT', "invoiceId" TEXT NOT NULL,
  "amount" DECIMAL(20,0) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchasePaymentAllocation_type_amount_check" CHECK ("paymentType" = 'PAYMENT' AND "amount" > 0)
);
CREATE UNIQUE INDEX "PurchaseInvoice_organizationId_id_key" ON "PurchaseInvoice"("organizationId", "id");
CREATE UNIQUE INDEX "PurchaseInvoice_organizationId_supplierId_id_key" ON "PurchaseInvoice"("organizationId", "supplierId", "id");
CREATE UNIQUE INDEX "PurchaseInvoice_organizationId_fiscalYearId_journalEntryId_key" ON "PurchaseInvoice"("organizationId", "fiscalYearId", "journalEntryId");
CREATE INDEX "PurchaseInvoice_organizationId_fiscalYearId_date_idx" ON "PurchaseInvoice"("organizationId", "fiscalYearId", "date");
CREATE INDEX "PurchaseInvoice_organizationId_supplierId_status_idx" ON "PurchaseInvoice"("organizationId", "supplierId", "status");
CREATE UNIQUE INDEX "PurchaseInvoiceLine_organizationId_invoiceId_position_key" ON "PurchaseInvoiceLine"("organizationId", "invoiceId", "position");
CREATE UNIQUE INDEX "PurchasePaymentAllocation_organizationId_paymentId_invoiceI_key" ON "PurchasePaymentAllocation"("organizationId", "paymentId", "invoiceId");
CREATE INDEX "PurchasePaymentAllocation_organizationId_invoiceId_idx" ON "PurchasePaymentAllocation"("organizationId", "invoiceId");
ALTER TABLE "PurchaseInvoice" ADD FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoice" ADD FOREIGN KEY ("organizationId", "fiscalYearId") REFERENCES "FiscalYear"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoice" ADD FOREIGN KEY ("organizationId", "supplierId") REFERENCES "Party"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoice" ADD FOREIGN KEY ("organizationId", "taxAccountId") REFERENCES "LedgerAccount"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoice" ADD FOREIGN KEY ("organizationId", "fiscalYearId", "journalEntryId") REFERENCES "JournalEntry"("organizationId", "fiscalYearId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoiceLine" ADD FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "PurchaseInvoice"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoiceLine" ADD FOREIGN KEY ("organizationId", "productId") REFERENCES "Product"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoiceLine" ADD FOREIGN KEY ("organizationId", "debitAccountId") REFERENCES "LedgerAccount"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchasePaymentAllocation" ADD FOREIGN KEY ("organizationId", "supplierId", "paymentId", "paymentType") REFERENCES "Payment"("organizationId", "partyId", "id", "type") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchasePaymentAllocation" ADD FOREIGN KEY ("organizationId", "supplierId", "invoiceId") REFERENCES "PurchaseInvoice"("organizationId", "supplierId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
