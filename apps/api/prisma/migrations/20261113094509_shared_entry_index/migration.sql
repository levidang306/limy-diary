-- CreateIndex
CREATE INDEX "Entry_coupleSpaceId_status_occurredOn_id_idx" ON "Entry"("coupleSpaceId", "status", "occurredOn" DESC, "id" DESC);
