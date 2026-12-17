ALTER TABLE "UsageSnapshot" ADD COLUMN "measurementTimeKnown" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX "UsageSnapshot_accountId_measurementTimeKnown_measuredAt_idx" ON "UsageSnapshot"("accountId", "measurementTimeKnown", "measuredAt");
