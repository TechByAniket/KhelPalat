-- AlterTable
ALTER TABLE "teams" ADD COLUMN "captain_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "teams_captain_id_key" ON "teams"("captain_id");

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_captain_id_fkey" FOREIGN KEY ("captain_id") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE;
