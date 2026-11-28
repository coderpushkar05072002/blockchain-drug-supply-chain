-- Replace users.status with is_active, keeping active accounts active.
ALTER TABLE "users" ADD COLUMN "is_active" BOOLEAN;

UPDATE "users" SET "is_active" = ("status" = 'active');

ALTER TABLE "users" ALTER COLUMN "is_active" SET NOT NULL;
ALTER TABLE "users" ALTER COLUMN "is_active" SET DEFAULT false;

DROP INDEX "users_status_role_idx";

ALTER TABLE "users" DROP COLUMN "status";

DROP TYPE "UserStatus";

CREATE INDEX "users_is_active_role_idx" ON "users"("is_active", "role");
