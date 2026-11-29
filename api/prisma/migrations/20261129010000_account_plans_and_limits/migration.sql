CREATE TYPE "UserType" AS ENUM ('USER', 'ADMIN');

CREATE TABLE "Plan" (
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "maxPortfolios" INTEGER,
  "maxTransactionsPerPortfolio" INTEGER,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Plan_pkey" PRIMARY KEY ("code"),
  CONSTRAINT "Plan_positive_limits" CHECK (
    ("maxPortfolios" IS NULL OR "maxPortfolios" > 0) AND
    ("maxTransactionsPerPortfolio" IS NULL OR "maxTransactionsPerPortfolio" > 0)
  )
);

INSERT INTO "Plan" ("code", "name", "maxPortfolios", "maxTransactionsPerPortfolio")
VALUES ('FREE', 'Free', 3, 15), ('PRO', 'Pro', NULL, NULL);

ALTER TABLE "User"
  ADD COLUMN "type" "UserType" NOT NULL DEFAULT 'USER',
  ADD COLUMN "planCode" TEXT NOT NULL DEFAULT 'FREE';

ALTER TABLE "User" ADD CONSTRAINT "User_planCode_fkey"
  FOREIGN KEY ("planCode") REFERENCES "Plan"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
