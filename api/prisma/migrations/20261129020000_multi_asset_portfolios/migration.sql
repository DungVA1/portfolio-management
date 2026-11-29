ALTER TYPE "AssetType" ADD VALUE 'CRYPTO';
ALTER TYPE "AssetType" ADD VALUE 'BANKING';
CREATE TYPE "DepositTermUnit" AS ENUM ('MONTHS', 'DAYS');
CREATE TABLE "CryptoTrade" (
 "id" TEXT PRIMARY KEY, "portfolioId" TEXT NOT NULL, "coinKey" TEXT NOT NULL, "symbol" TEXT NOT NULL,
 "type" "TxType" NOT NULL, "quantity" DECIMAL(32,12) NOT NULL CHECK ("quantity" > 0),
 "price" DECIMAL(28,8) NOT NULL CHECK ("price" > 0), "fee" DECIMAL(24,4) NOT NULL DEFAULT 0 CHECK ("fee" >= 0),
 "occurredAt" TIMESTAMPTZ(3) NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CryptoTrade_portfolioId_occurredAt_idx" ON "CryptoTrade"("portfolioId", "occurredAt");
CREATE TABLE "CryptoQuote" (
 "id" TEXT PRIMARY KEY, "portfolioId" TEXT NOT NULL, "coinKey" TEXT NOT NULL,
 "price" DECIMAL(28,8) NOT NULL CHECK ("price" > 0), "observedAt" TIMESTAMPTZ(3) NOT NULL,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CryptoQuote_portfolioId_coinKey_observedAt_key" ON "CryptoQuote"("portfolioId", "coinKey", "observedAt");
CREATE TABLE "Bank" ("code" TEXT PRIMARY KEY, "name" TEXT NOT NULL, "isActive" BOOLEAN NOT NULL DEFAULT true);
INSERT INTO "Bank" ("code", "name") VALUES
 ('VCB','Vietcombank'),('BIDV','BIDV'),('AGRIBANK','Agribank'),('VIETINBANK','VietinBank'),
 ('TCB','Techcombank'),('MB','MB Bank'),('ACB','ACB'),('VPB','VPBank'),('TPB','TPBank'),
 ('SACOMBANK','Sacombank'),('HDB','HDBank'),('VIB','VIB'),('SHB','SHB'),('MSB','MSB'),('OTHER','Other');
CREATE TABLE "BankDeposit" (
 "id" TEXT PRIMARY KEY, "portfolioId" TEXT NOT NULL, "label" TEXT NOT NULL, "bankCode" TEXT NOT NULL, "bankName" TEXT NOT NULL,
 "currency" TEXT NOT NULL DEFAULT 'VND', "principal" DECIMAL(24,4) NOT NULL CHECK ("principal" > 0),
 "annualRate" DECIMAL(9,4) NOT NULL CHECK ("annualRate" >= 0 AND "annualRate" <= 100),
 "depositDate" DATE NOT NULL, "termValue" INTEGER NOT NULL CHECK ("termValue" > 0),
 "termUnit" "DepositTermUnit" NOT NULL, "maturityDate" DATE NOT NULL CHECK ("maturityDate" > "depositDate"),
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("bankCode") REFERENCES "Bank"("code") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "BankDeposit_portfolioId_depositDate_idx" ON "BankDeposit"("portfolioId", "depositDate");
