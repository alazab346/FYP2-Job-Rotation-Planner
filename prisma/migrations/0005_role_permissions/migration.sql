-- D-34: role-based permissions editable by the Administrator.
-- Rows are filled by the API on start-up (catalogue + default grants), because
-- roles are only seeded after migrations run.
CREATE TABLE "permission" (
    "permission_key" VARCHAR(50) NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "description" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "permission_pkey" PRIMARY KEY ("permission_key")
);

CREATE TABLE "role_permission" (
    "role_id" INTEGER NOT NULL,
    "permission_key" VARCHAR(50) NOT NULL,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("role_id","permission_key")
);

ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("role_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_permission_key_fkey" FOREIGN KEY ("permission_key") REFERENCES "permission"("permission_key") ON DELETE CASCADE ON UPDATE CASCADE;
