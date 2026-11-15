-- D-35: account profile (full name, email, phone) and password management.
ALTER TABLE "app_user" ADD COLUMN "full_name" VARCHAR(100),
ADD COLUMN "email" VARCHAR(255),
ADD COLUMN "phone" VARCHAR(30),
ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "session_version" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "password_changed_at" TIMESTAMP(3),
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX "app_user_email_key" ON "app_user"("email");
