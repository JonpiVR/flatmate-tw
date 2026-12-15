"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { paymentRequest } from "@/lib/risk-patterns";
import { LOBBY_DAYS, SEAT_HOURS, freeSeat, joinBlock, note, postGender, roomsOf, tick, type Gender } from "@/lib/lobby";

const H = 3600e3;
const loc = (form: FormData) => String(form.get("locale") ?? "zh-TW");
const back = (locale: string, id: string, q = "") => redirect(`/${locale}/lobbies/${id}${q}`);

/** Start a lobby for a whole flat; the host takes seat 1 (reserved, 48 h to lock like everyone). */
export async function createLobby(form: FormData) {
  const locale = loc(form);
  const flatId = String(form.get("flatId") ?? "");
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  const flat = await db.externalListing.findUnique({ where: { id: flatId } });
  if (!flat || flat.gone || flat.offerType !== "whole_flat") redirect(`/${locale}/explore?type=whole`);
  const open = await db.lobbyRoom.findFirst({ where: { flatId, status: "open", expiresAt: { gt: new Date() } }, select: { id: true } });
  if (open) back(locale, open.id); // one open lobby per flat: join that one

  const fixed = postGender(flat.genderRule);
  const asked = String(form.get("gender") ?? "mixed");
  const gender: Gender = fixed ?? (asked === "female" || asked === "male" ? asked : "mixed");
  const block = await joinBlock(user, { id: "", gender, status: "open" });
  if (block) redirect(`/${locale}/lobbies/new?flat=${flatId}&e=${block}`);

  // seats per bedroom: what the host picked, never more than the post allows
  const rooms = roomsOf(flat);
  const counts = rooms.map((r, i) => Math.min(r.seats, Math.max(1, parseInt(String(form.get(`room${i + 1}`) ?? r.seats), 10) || r.seats)));
  if (counts.reduce((a, b) => a + b, 0) < 2) redirect(`/${locale}/explore?type=whole`);
  const seats: { number: number; room: number }[] = [];
  counts.forEach((c, i) => { for (let k = 0; k < c; k++) seats.push({ number: seats.length + 1, room: i + 1 }); });

  const now = new Date();
  const lobby = await db.$transaction(async (tx) => {
    const l = await tx.lobbyRoom.create({
      data: {
        flatId, hostId: user.id, gender, genderLocked: !!fixed,
        expiresAt: new Date(now.getTime() + LOBBY_DAYS * 24 * H),
        seats: { create: seats.map((s) => (s.number === 1 ? { ...s, userId: user.id, state: "reserved", joinedAt: now, deadline: new Date(now.getTime() + SEAT_HOURS * H) } : s)) },
      },
    });
    await note(tx, l.id, "opened", { name: user.name, n: seats.length });
    return l;
  });
  back(locale, lobby.id);
}

/** Take an open seat (not one offered to someone in the queue). */
export async function takeSeat(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const user = await getUser();
  await tick(lobbyId);
  const lobby = await db.lobbyRoom.findUnique({ where: { id: lobbyId } });
  if (!lobby) redirect(`/${locale}/explore?type=whole`);
  const block = await joinBlock(user, lobby);
  if (block === "login") redirect(`/${locale}/login`);
  if (block) back(locale, lobbyId, `?e=${block}`);
  const now = new Date();
  await db.$transaction(async (tx) => {
    const seat = await tx.lobbySeat.findFirst({ where: { lobbyId, state: "open" }, orderBy: { number: "asc" } });
    if (!seat) return;
    await tx.lobbySeat.update({ where: { id: seat.id }, data: { userId: user!.id, state: "reserved", joinedAt: now, deadline: new Date(now.getTime() + SEAT_HOURS * H) } });
    await tx.lobbyQueue.deleteMany({ where: { lobbyId, userId: user!.id } });
    await note(tx, lobbyId, "joined", { name: user!.name, seat: seat.number, hours: SEAT_HOURS });
  });
  revalidatePath(`/${locale}/lobbies/${lobbyId}`);
  back(locale, lobbyId);
}

/** Queue #1 takes the seat offered to them: it becomes a normal 48 h reservation. */
export async function acceptOffer(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  await tick(lobbyId);
  const now = new Date();
  await db.$transaction(async (tx) => {
    const seat = await tx.lobbySeat.findFirst({ where: { lobbyId, userId: user.id, state: "offered" } });
    if (!seat) return;
    await tx.lobbySeat.update({ where: { id: seat.id }, data: { state: "reserved", joinedAt: now, deadline: new Date(now.getTime() + SEAT_HOURS * H) } });
    await note(tx, lobbyId, "joined", { name: user.name, seat: seat.number, hours: SEAT_HOURS });
  });
  back(locale, lobbyId);
}

/** Lock: a promise to the group, no money. (Phase 3 adds: only after answering the routine questions.) */
export async function lockSeat(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  await tick(lobbyId);
  await db.$transaction(async (tx) => {
    const seat = await tx.lobbySeat.findFirst({ where: { lobbyId, userId: user.id, state: "reserved" }, include: { lobby: { select: { status: true } } } });
    if (!seat || seat.lobby.status !== "open") return;
    await tx.lobbySeat.update({ where: { id: seat.id }, data: { state: "locked", lockedAt: new Date(), deadline: null } });
    await note(tx, lobbyId, "locked", { name: user.name, seat: seat.number });
  });
  await tick(lobbyId);
  back(locale, lobbyId);
}

/** Leave the seat (unlock, pass on an offer, or give up a reservation). The seat goes to the queue. */
export async function leaveSeat(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  await db.$transaction(async (tx) => {
    const seat = await tx.lobbySeat.findFirst({ where: { lobbyId, userId: user.id }, include: { lobby: true } });
    if (!seat || !["open"].includes(seat.lobby.status)) return;
    await note(tx, lobbyId, seat.state === "offered" ? "passed" : "left", { name: user.name, seat: seat.number });
    await freeSeat(tx, seat, false);
    if (seat.lobby.hostId === user.id) {
      // the host role moves to whoever has been in the longest
      const next = await tx.lobbySeat.findFirst({ where: { lobbyId, userId: { not: null }, state: { in: ["reserved", "locked"] } }, orderBy: { joinedAt: "asc" } });
      if (next?.userId) await tx.lobbyRoom.update({ where: { id: lobbyId }, data: { hostId: next.userId } });
    }
  });
  await tick(lobbyId);
  back(locale, lobbyId);
}

export async function joinQueue(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const user = await getUser();
  const lobby = await db.lobbyRoom.findUnique({ where: { id: lobbyId } });
  if (!lobby) redirect(`/${locale}/explore?type=whole`);
  const block = await joinBlock(user, lobby);
  if (block === "login") redirect(`/${locale}/login`);
  if (block) back(locale, lobbyId, `?e=${block}`);
  await db.lobbyQueue.upsert({ where: { lobbyId_userId: { lobbyId, userId: user!.id } }, create: { lobbyId, userId: user!.id }, update: {} });
  await tick(lobbyId); // a free seat goes to the queue straight away
  back(locale, lobbyId);
}

export async function leaveQueue(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  await db.lobbyQueue.deleteMany({ where: { lobbyId, userId: user.id } });
  back(locale, lobbyId);
}

/** Lobby chat: seat holders only. Same safety rules as the normal chat (no payment requests, rate limit). */
export async function sendLobbyMessage(lobbyId: string, body: string) {
  const user = await getUser();
  if (!user) return { error: "login" as const };
  const text = body.trim().slice(0, 2000);
  if (!text) return { error: "empty" as const };
  const seat = await db.lobbySeat.findFirst({ where: { lobbyId, userId: user.id, state: { in: ["reserved", "locked"] } } });
  if (!seat) return { error: "forbidden" as const };
  const lastHour = await db.lobbyMessage.count({ where: { senderId: user.id, createdAt: { gt: new Date(Date.now() - H) } } });
  if (lastHour >= 60) return { error: "limit" as const };
  if (user.riskLevel === "high") return { error: "review" as const };
  if (paymentRequest(text)) return { error: "payment" as const };
  await db.lobbyMessage.create({ data: { lobbyId, senderId: user.id, body: text } });
  return { ok: true as const };
}
