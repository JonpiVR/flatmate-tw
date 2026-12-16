-- CreateTable
CREATE TABLE "LobbyRoom" (
    "id" TEXT NOT NULL,
    "flatId" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "gender" TEXT NOT NULL DEFAULT 'mixed',
    "genderLocked" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'open',
    "closedReason" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LobbyRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LobbySeat" (
    "id" TEXT NOT NULL,
    "lobbyId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "room" INTEGER NOT NULL,
    "userId" TEXT,
    "state" TEXT NOT NULL DEFAULT 'open',
    "deadline" TIMESTAMP(3),
    "joinedAt" TIMESTAMP(3),
    "lockedAt" TIMESTAMP(3),

    CONSTRAINT "LobbySeat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LobbyQueue" (
    "lobbyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LobbyQueue_pkey" PRIMARY KEY ("lobbyId","userId")
);

-- CreateTable
CREATE TABLE "LobbyMessage" (
    "id" TEXT NOT NULL,
    "lobbyId" TEXT NOT NULL,
    "senderId" TEXT,
    "body" TEXT,
    "event" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LobbyMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LobbyRoom_flatId_status_idx" ON "LobbyRoom"("flatId", "status");

-- CreateIndex
CREATE INDEX "LobbyRoom_status_expiresAt_idx" ON "LobbyRoom"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "LobbySeat_userId_idx" ON "LobbySeat"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "LobbySeat_lobbyId_number_key" ON "LobbySeat"("lobbyId", "number");

-- CreateIndex
CREATE INDEX "LobbyQueue_lobbyId_createdAt_idx" ON "LobbyQueue"("lobbyId", "createdAt");

-- CreateIndex
CREATE INDEX "LobbyMessage_lobbyId_createdAt_idx" ON "LobbyMessage"("lobbyId", "createdAt");

-- AddForeignKey
ALTER TABLE "LobbyRoom" ADD CONSTRAINT "LobbyRoom_flatId_fkey" FOREIGN KEY ("flatId") REFERENCES "ExternalListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyRoom" ADD CONSTRAINT "LobbyRoom_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbySeat" ADD CONSTRAINT "LobbySeat_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "LobbyRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbySeat" ADD CONSTRAINT "LobbySeat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyQueue" ADD CONSTRAINT "LobbyQueue_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "LobbyRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyQueue" ADD CONSTRAINT "LobbyQueue_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyMessage" ADD CONSTRAINT "LobbyMessage_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "LobbyRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyMessage" ADD CONSTRAINT "LobbyMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
