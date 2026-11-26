-- 0012_user_session: persistent per-device sign-in sessions (final security review, 2026-11-26).
-- Additive: one new table with two indexes and a foreign key to app_user (ON DELETE CASCADE, matching the permanent
-- account deletion of D-36). No existing table, column or row is changed. Generated with `prisma migrate diff`.

-- CreateTable
CREATE TABLE "user_session" (
    "session_hash" CHAR(64) NOT NULL,
    "user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "user_session_pkey" PRIMARY KEY ("session_hash")
);

-- CreateIndex
CREATE INDEX "user_session_user_id_idx" ON "user_session"("user_id");

-- CreateIndex
CREATE INDEX "user_session_expires_at_idx" ON "user_session"("expires_at");

-- AddForeignKey
ALTER TABLE "user_session" ADD CONSTRAINT "user_session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

