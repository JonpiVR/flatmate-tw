-- AlterTable
ALTER TABLE "LobbySeat" ADD COLUMN     "signedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "LobbyAnswer" (
    "lobbyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "doneAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LobbyAnswer_pkey" PRIMARY KEY ("lobbyId","userId")
);

-- CreateTable
CREATE TABLE "LobbyTopic" (
    "id" TEXT NOT NULL,
    "lobbyId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "conflict" BOOLEAN NOT NULL,
    "detail" JSONB,
    "proposal" JSONB NOT NULL,
    "cons" JSONB,
    "accepts" TEXT[],
    "agreedAt" TIMESTAMP(3),

    CONSTRAINT "LobbyTopic_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LobbyTopic_lobbyId_key_key" ON "LobbyTopic"("lobbyId", "key");

-- AddForeignKey
ALTER TABLE "LobbyAnswer" ADD CONSTRAINT "LobbyAnswer_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "LobbyRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyAnswer" ADD CONSTRAINT "LobbyAnswer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LobbyTopic" ADD CONSTRAINT "LobbyTopic_lobbyId_fkey" FOREIGN KEY ("lobbyId") REFERENCES "LobbyRoom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
