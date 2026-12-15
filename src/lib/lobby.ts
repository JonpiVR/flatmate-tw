import "server-only";
import type { Prisma, User } from "@prisma/client";
import { db } from "./db";
import { findTopics, type Member } from "./routines";
import type { RoutineAnswers } from "./options";

// Lobby rules (concept "whole flats + lobby", agreed with the team):
//   - one seat per bedroom; 2 only where the post allows it (ExternalListing.roomSeats from the judge step)
//   - verified university email to join or queue
//   - all female / all male / mixed; 限女 or 限男 in the post sets it and it can't be changed
//   - joining reserves a seat for SEAT_HOURS: answer the routine questions and lock, or drop to the back of the queue
//   - when a seat opens, the first person in the queue gets OFFER_HOURS to take it, then it passes on
//   - a lobby is open LOBBY_DAYS; it closes earlier if the agents see the post is gone (the flat may be rented)
// Flatmate never holds money: a lock is a promise to the group.
// There is no background job for the timers: tick() applies them whenever someone opens or acts on a lobby.

export const SEAT_HOURS = 48;
export const FINAL_HOURS = 24; // after the group viewing: confirm "still in"
export const NOTICE_DAYS = 30; // 1 month's notice after moving in
export const OFFER_HOURS = 24;
export const LOBBY_DAYS = 14;
const H = 3600e3;

export type Gender = "mixed" | "female" | "male";
export type RoomSeat = { room: string; seats: number; bed: "double" | "single" | null; quote: string | null };

/** Bedrooms of a whole flat with the most seats the post allows in each. */
export function roomsOf(flat: { roomSeats: Prisma.JsonValue | null; bedrooms: number | null }): RoomSeat[] {
  const rs = (flat.roomSeats as RoomSeat[] | null)?.filter((r) => r && Number.isInteger(r.seats) && r.seats >= 1 && r.seats <= 2);
  if (rs?.length) return rs;
  return Array.from({ length: flat.bedrooms ?? 0 }, (_, i) => ({ room: `bedroom${i + 1}`, seats: 1, bed: null, quote: null }));
}

/** Gender the post fixes, if any. */
export function postGender(genderRule: string | null): "female" | "male" | null {
  return genderRule === "female" ? "female" : genderRule === "male" ? "male" : null;
}

export type JoinBlock = "login" | "consent" | "edu" | "gender" | "genderUnset" | "closed" | "member" | null;

/** Why this user can't join (or queue for) this lobby, or null. */
export async function joinBlock(user: User | null, lobby: { id: string; gender: string; status: string }): Promise<JoinBlock> {
  if (!user) return "login";
  if (!user.consentAt) return "consent";
  // after move-in only the queue is open (applying for a seat someone gave notice on)
  if (lobby.status !== "open" && lobby.status !== "moved_in") return "closed";
  if (!user.verifiedEduEmail) return "edu";
  if (lobby.gender !== "mixed") {
    const p = await db.profile.findUnique({ where: { userId: user.id }, select: { gender: true } });
    if (!p?.gender) return "genderUnset";
    if (p.gender !== lobby.gender) return "gender";
  }
  const seated = await db.lobbySeat.findFirst({ where: { lobbyId: lobby.id, userId: user.id }, select: { id: true } });
  return seated ? "member" : null;
}

/** May this user post in / read the private parts of the lobby? Seat holders only (offered seats included). */
export async function seatOf(lobbyId: string, userId: string | undefined) {
  if (!userId) return null;
  return db.lobbySeat.findFirst({ where: { lobbyId, userId } });
}

type Tx = Prisma.TransactionClient;
export async function note(tx: Tx, lobbyId: string, key: string, values: Record<string, string | number> = {}) {
  await tx.lobbyMessage.create({ data: { lobbyId, event: { key, values } } });
}

/** Offers every free seat to the front of the queue (24 h each). */
async function offerFreeSeats(tx: Tx, lobbyId: string, now: Date) {
  const free = await tx.lobbySeat.findMany({ where: { lobbyId, state: "open" }, orderBy: { number: "asc" } });
  for (const seat of free) {
    const next = await tx.lobbyQueue.findFirst({ where: { lobbyId }, orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } } } });
    if (!next) return;
    await tx.lobbyQueue.delete({ where: { lobbyId_userId: { lobbyId, userId: next.userId } } });
    await tx.lobbySeat.update({ where: { id: seat.id }, data: { userId: next.userId, state: "offered", deadline: new Date(now.getTime() + OFFER_HOURS * H), joinedAt: null, lockedAt: null } });
    await note(tx, lobbyId, "offered", { name: next.user.name, seat: seat.number, hours: OFFER_HOURS });
  }
}

/** Frees a seat; its holder goes to the back of the queue when `toQueue`. */
export async function freeSeat(tx: Tx, seat: { id: string; lobbyId: string; userId: string | null }, toQueue: boolean, now = new Date()) {
  await tx.lobbySeat.update({ where: { id: seat.id }, data: { userId: null, state: "open", deadline: null, joinedAt: null, lockedAt: null, signedAt: null } });
  if (seat.userId) await tx.lobbyAnswer.deleteMany({ where: { lobbyId: seat.lobbyId, userId: seat.userId } }); // answers are private to this lobby
  if (toQueue && seat.userId) {
    await tx.lobbyQueue.upsert({
      where: { lobbyId_userId: { lobbyId: seat.lobbyId, userId: seat.userId } },
      create: { lobbyId: seat.lobbyId, userId: seat.userId, createdAt: now },
      update: { createdAt: now },
    });
  }
  await offerFreeSeats(tx, seat.lobbyId, now);
}

/**
 * Applies the timers and rules to one lobby. Safe to call on every page view.
 * Order: post gone → closed; past LOBBY_DAYS without every seat locked → closed; lapsed reservations and offers →
 * holder to the back of the queue; free seats → offered to the queue; every seat locked → team contract.
 */
export async function tick(lobbyId: string) {
  const now = new Date();
  await db.$transaction(async (tx) => {
    const lobby = await tx.lobbyRoom.findUnique({ where: { id: lobbyId }, include: { flat: { select: { gone: true } }, seats: { include: { user: { select: { name: true } } } } } });
    if (!lobby || lobby.status === "closed") return;
    const close = async (reason: string) => {
      await tx.lobbyRoom.update({ where: { id: lobbyId }, data: { status: "closed", closedReason: reason } });
      await note(tx, lobbyId, `closed_${reason}`);
    };
    if (lobby.flat.gone && ["open", "contract", "viewing"].includes(lobby.status)) return close("post_gone");
    const allLocked = lobby.seats.every((s) => s.state === "locked");
    if (lobby.status === "open" && !allLocked && lobby.expiresAt < now) return close("expired");
    if (lobby.status === "viewing" && lobby.viewingAt) {
      // after the viewing everyone has FINAL_HOURS to say "still in"; whoever doesn't steps back
      const end = new Date(lobby.viewingAt.getTime() + FINAL_HOURS * H);
      if (end < now) {
        const out = lobby.seats.filter((s) => s.userId && !s.finalAt);
        if (out.length) {
          await reopen(tx, lobbyId, now);
          for (const s of out) {
            await note(tx, lobbyId, "finalLapsed", { name: s.user?.name ?? "", seat: s.number });
            await freeSeat(tx, s, false, now);
          }
        }
      }
      return;
    }
    if (lobby.status === "moved_in") {
      // a notice ran out without anyone taking the seat: the leaver is out, the seat stays open for the queue
      for (const s of lobby.seats) {
        if (s.userId && s.leaveOn && s.leaveOn < now) {
          await note(tx, lobbyId, "noticeEnded", { name: s.user?.name ?? "", seat: s.number });
          await tx.lobbySeat.update({ where: { id: s.id }, data: { userId: null, state: "open", noticeAt: null, leaveOn: null, signedAt: null, finalAt: null, lockedAt: null } });
          await tx.lobbyAnswer.deleteMany({ where: { lobbyId, userId: s.userId } });
        }
      }
      return;
    }
    if (lobby.status !== "open") return;

    for (const s of lobby.seats) {
      if ((s.state === "reserved" || s.state === "offered") && s.deadline && s.deadline < now) {
        await note(tx, lobbyId, s.state === "reserved" ? "lapsed" : "offerLapsed", { name: s.user?.name ?? "", seat: s.number });
        await freeSeat(tx, s, true, now);
      }
    }
    await offerFreeSeats(tx, lobbyId, now);
    const seats = await tx.lobbySeat.findMany({ where: { lobbyId } });
    if (seats.every((s) => !s.userId)) return close("empty");
    if (seats.every((s) => s.state === "locked")) {
      await tx.lobbyRoom.update({ where: { id: lobbyId }, data: { status: "contract" } });
      await note(tx, lobbyId, "allLocked", { n: seats.length });
      await draftContract(tx, lobbyId);
    }
  });
}

/** Everyone locked: compare the private answers and draft the team contract (one topic per clause). */
async function draftContract(tx: Tx, lobbyId: string) {
  const seats = await tx.lobbySeat.findMany({ where: { lobbyId, userId: { not: null } }, orderBy: { number: "asc" }, include: { user: { select: { id: true, name: true } } } });
  const answers = await tx.lobbyAnswer.findMany({ where: { lobbyId } });
  const members: Member[] = seats.map((s) => ({ userId: s.user!.id, name: s.user!.name, a: (answers.find((a) => a.userId === s.userId)?.answers ?? {}) as RoutineAnswers }));
  const topics = findTopics(members);
  await tx.lobbyTopic.deleteMany({ where: { lobbyId } });
  const now = new Date();
  await tx.lobbyTopic.createMany({
    data: topics.map((t, i) => ({
      lobbyId, key: t.key, order: i, conflict: t.conflict,
      detail: t.detail ?? undefined, proposal: t.proposal, cons: t.cons ?? undefined,
      accepts: [], agreedAt: t.conflict ? null : now,
    })),
  });
  const n = topics.filter((t) => t.conflict).length;
  await note(tx, lobbyId, n ? "conflictsFound" : "noConflicts", { n });
}

/** Someone left during the team contract: the seat reopens, the draft and signatures are dropped. */
export async function reopen(tx: Tx, lobbyId: string, now = new Date()) {
  const lobby = await tx.lobbyRoom.findUnique({ where: { id: lobbyId } });
  if (!lobby || !["contract", "viewing"].includes(lobby.status)) return;
  await tx.lobbyTopic.deleteMany({ where: { lobbyId } });
  await tx.lobbySlot.deleteMany({ where: { lobbyId } });
  await tx.lobbySeat.updateMany({ where: { lobbyId }, data: { signedAt: null, finalAt: null } });
  // the queue needs time to fill the seat: at least an offer + a reservation
  const minEnd = new Date(now.getTime() + (OFFER_HOURS + SEAT_HOURS) * H);
  await tx.lobbyRoom.update({ where: { id: lobbyId }, data: { status: "open", viewingAt: null, expiresAt: lobby.expiresAt > minEnd ? lobby.expiresAt : minEnd } });
  await note(tx, lobbyId, "reopened");
}

/** Open lobbies for these flats (for the Agent finds cards). */
export async function openLobbiesFor(flatIds: string[]) {
  if (!flatIds.length) return new Map<string, { id: string; taken: number; seats: number; members: { name: string; avatarUrl: string | null }[] }>();
  const rows = await db.lobbyRoom.findMany({
    where: {
      flatId: { in: flatIds },
      OR: [
        { status: "open", expiresAt: { gt: new Date() } },
        { status: "moved_in", seats: { some: { OR: [{ userId: null }, { leaveOn: { not: null } }] } } },
      ],
    },
    include: { seats: { include: { user: { select: { name: true, avatarUrl: true } } }, orderBy: { number: "asc" } } },
  });
  return new Map(
    rows.map((l) => [
      l.flatId,
      {
        id: l.id,
        taken: l.seats.filter((s) => s.userId && !s.leaveOn).length,
        seats: l.seats.length,
        members: l.seats.flatMap((s) => (s.user ? [s.user] : [])),
      },
    ]),
  );
}

export const hoursLeft = (d: Date | null, now = Date.now()) => (d ? Math.max(0, Math.ceil((d.getTime() - now) / H)) : 0);
export const daysLeft = (d: Date, now = Date.now()) => Math.max(0, Math.ceil((d.getTime() - now) / (24 * H)));

/** "2027-03": the monthly check-in period. */
export const periodOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
/** First day of next month: when this month's check-in is due. */
export const checkinDue = (d = new Date()) => new Date(d.getFullYear(), d.getMonth() + 1, 1);
/** Weekly cleaning rota: the area for seat index i this week. */
export const ROTA_AREAS = ["kitchen", "bathroom", "living"] as const;
export function rotaArea(i: number, d = new Date()) {
  const week = Math.floor(d.getTime() / (7 * 864e5));
  return ROTA_AREAS[(week + i) % ROTA_AREAS.length];
}
