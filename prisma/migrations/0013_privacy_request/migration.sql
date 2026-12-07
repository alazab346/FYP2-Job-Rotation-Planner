-- 0013_privacy_request: privacy & data-deletion request tracking (compliance).
-- Additive: one new table with indexes and foreign keys to app_user. No existing table, column or row is changed.

-- CreateTable
CREATE TABLE "privacy_request" (
    "request_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "request_type" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "reason" TEXT,
    "reviewed_by_id" INTEGER,
    "review_note" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "privacy_request_pkey" PRIMARY KEY ("request_id")
);

-- CreateIndex
CREATE INDEX "privacy_request_user_id_idx" ON "privacy_request"("user_id");

-- CreateIndex
CREATE INDEX "privacy_request_status_idx" ON "privacy_request"("status");

-- AddForeignKey
ALTER TABLE "privacy_request" ADD CONSTRAINT "privacy_request_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "privacy_request" ADD CONSTRAINT "privacy_request_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "app_user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
