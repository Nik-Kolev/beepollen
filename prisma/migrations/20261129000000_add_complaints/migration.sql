-- CreateTable
CREATE TABLE "Complaint" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "channel" TEXT NOT NULL DEFAULT 'WEBSITE',
    "enteredBy" TEXT,
    "productId" INTEGER,
    "goods" TEXT NOT NULL,
    "orderReference" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "remedy" TEXT NOT NULL,
    "upheldAt" DATETIME,
    "rejectedAt" DATETIME,
    "resolution" TEXT,
    "adminEmail" TEXT,
    "resolutionEmail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Complaint_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Complaint_productId_idx" ON "Complaint"("productId");
