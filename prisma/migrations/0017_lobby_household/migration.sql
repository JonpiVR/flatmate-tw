-- AlterTable
ALTER TABLE "LobbyQueue" ADD COLUMN     "accepts" TEXT[];

-- AlterTable
ALTER TABLE "LobbyRoom" ADD COLUMN     "movedInAt" TIMESTAMP(3),
ADD COLUMN     "viewingAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "LobbySeat" ADD COLUMN     "finalAt" TIMESTAMP(3),
ADD COLUMN     "leaveOn" TIMESTAMP(3),
ADD COLUMN     "noticeAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "LobbySlot" (
    "id" TEXT NOT NULL,
    "lobbyId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "votes" TEXT[],
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LobbySlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LobbyCheckin" (
    "lobbyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LobbyCheckin_pkey" PRIMARY KEY ("lobbyId","userId","period")
);

-- CreateIndex
CREATE INDEX "LobbySlot_lobbyId_startsAt_idx" ON "LobbySlot"("lobbyId", "startsAt");

-- AddForeignKey
ALTER TABLE "LobbySlot" ADD CONSTRAINT "LobbySlot_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "LobbyRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyCheckin" ADD CONSTRAINT "LobbyCheckin_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "LobbyRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyCheckin" ADD CONSTRAINT "LobbyCheckin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
