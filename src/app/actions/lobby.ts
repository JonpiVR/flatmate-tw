"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { paymentRequest } from "@/lib/risk-patterns";
import { LOBBY_DAYS, NOTICE_DAYS, SEAT_HOURS, freeSeat, periodOf, joinBlock, note, postGender, reopen, roomsOf, tick, type Gender } from "@/lib/lobby";
import { ROUTINE_QUESTIONS, type RoutineAnswers } from "@/lib/options";
import { answered } from "@/lib/routines";
import { AI_ENABLED, chatJson } from "@/lib/ai";
import { aiAllowed } from "@/lib/ai-limit";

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

/** Lock: a promise to the group, no money. Only after answering the routine questions. */
export async function lockSeat(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  await tick(lobbyId);
  await db.$transaction(async (tx) => {
    const seat = await tx.lobbySeat.findFirst({ where: { lobbyId, userId: user.id, state: "reserved" }, include: { lobby: { select: { status: true } } } });
    if (!seat || seat.lobby.status !== "open") return;
    const mine = await tx.lobbyAnswer.findUnique({ where: { lobbyId_userId: { lobbyId, userId: user.id } } });
    if (!mine?.doneAt) return;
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
    if (!seat || !["open", "contract", "viewing"].includes(seat.lobby.status)) return;
    await note(tx, lobbyId, seat.state === "offered" ? "passed" : "left", { name: user.name, seat: seat.number });
    await reopen(tx, lobbyId);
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

/** Saves one page of the private routine questions. Answers can change only while the lobby is still filling. */
export async function saveAnswers(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const page = Number(form.get("page")) === 2 ? 2 : 1;
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  const seat = await db.lobbySeat.findFirst({ where: { lobbyId, userId: user.id, state: { in: ["reserved", "locked"] } }, include: { lobby: { select: { status: true } } } });
  const applicant = await db.lobbyQueue.findFirst({ where: { lobbyId, userId: user.id, lobby: { status: "moved_in" } } });
  if (!(seat && seat.lobby.status === "open") && !applicant) back(locale, lobbyId);
  const old = await db.lobbyAnswer.findUnique({ where: { lobbyId_userId: { lobbyId, userId: user.id } } });
  const a: RoutineAnswers = { ...((old?.answers ?? {}) as RoutineAnswers) };
  for (const q of ROUTINE_QUESTIONS.filter((q) => q.page === page)) {
    const v = String(form.get(q.key) ?? "");
    if ((q.opts as readonly string[]).includes(v)) a[q.key] = v;
  }
  const missing = ROUTINE_QUESTIONS.filter((q) => q.page === page && !a[q.key]).length;
  const doneAt = answered(a) ? (old?.doneAt ?? new Date()) : null;
  await db.lobbyAnswer.upsert({
    where: { lobbyId_userId: { lobbyId, userId: user.id } },
    create: { lobbyId, userId: user.id, answers: a, doneAt },
    update: { answers: a, doneAt },
  });
  if (missing) redirect(`/${locale}/lobbies/${lobbyId}/questions?page=${page}&e=missing`);
  if (page === 1) redirect(`/${locale}/lobbies/${lobbyId}/questions?page=2`);
  back(locale, lobbyId, "?answered=1");
}

async function contractMember(lobbyId: string) {
  const user = await getUser();
  if (!user) return null;
  const seat = await db.lobbySeat.findFirst({ where: { lobbyId, userId: user.id, state: "locked" }, include: { lobby: { select: { status: true } } } });
  return seat && seat.lobby.status === "contract" ? { user, seat } : null;
}
const toContract = (locale: string, id: string, q = "") => redirect(`/${locale}/lobbies/${id}/contract${q}`);

/** Accept the current proposal for a conflict. When everyone has, the topic is agreed. */
export async function acceptTopic(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const topicId = String(form.get("topicId"));
  const m = await contractMember(lobbyId);
  if (!m) toContract(locale, lobbyId);
  await db.$transaction(async (tx) => {
    const t = await tx.lobbyTopic.findFirst({ where: { id: topicId, lobbyId } });
    if (!t || t.agreedAt || t.accepts.includes(m!.user.id)) return;
    const accepts = [...t.accepts, m!.user.id];
    const members = await tx.lobbySeat.findMany({ where: { lobbyId, userId: { not: null } }, select: { userId: true } });
    const all = members.every((s) => accepts.includes(s.userId!));
    await tx.lobbyTopic.update({ where: { id: t.id }, data: { accepts, agreedAt: all ? new Date() : null } });
    await note(tx, lobbyId, all ? "agreed" : "accepted", { name: m!.user.name, topic: t.key });
    if (all && !(await tx.lobbyTopic.count({ where: { lobbyId, agreedAt: null } }))) await note(tx, lobbyId, "allAgreed");
  });
  toContract(locale, lobbyId);
}

/** Ask the AI for another proposal for a conflict, using the answers in conflict and the recent lobby chat. */
export async function aiPropose(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const topicId = String(form.get("topicId"));
  const m = await contractMember(lobbyId);
  if (!m) toContract(locale, lobbyId);
  const t = await db.lobbyTopic.findFirst({ where: { id: topicId, lobbyId, agreedAt: null } });
  if (!t || !AI_ENABLED) toContract(locale, lobbyId);
  if (!aiAllowed(m!.user.id, "lobbyPropose", 10)) toContract(locale, lobbyId, "?e=aiLimit");
  const chat = await db.lobbyMessage.findMany({ where: { lobbyId, senderId: { not: null } }, orderBy: { createdAt: "desc" }, take: 20, include: { sender: { select: { name: true } } } });
  const r = await chatJson<{ en?: string; zh?: string }>(
    "You moderate a flatshare group in Taiwan agreeing on house rules. Propose ONE fair compromise clause for the topic, " +
      "taking both sides' routines and the chat into account. Concrete times/numbers, one or two short sentences, friendly and neutral, " +
      "no money changing hands through the platform, nothing about anyone's character. " +
      'Answer as JSON: {"en": "<clause in English>", "zh": "<the same clause in Traditional Chinese (Taiwan)>"}',
    JSON.stringify({
      topic: t!.key,
      answers: t!.detail,
      currentProposal: t!.proposal,
      chat: chat.reverse().map((c) => `${c.sender?.name}: ${c.body}`),
    }),
    { timeoutMs: 45_000 },
  );
  const en = r?.en?.trim().slice(0, 400), zh = r?.zh?.trim().slice(0, 300);
  if (!en || !zh) toContract(locale, lobbyId, "?e=ai");
  await db.$transaction(async (tx) => {
    await tx.lobbyTopic.update({ where: { id: t!.id }, data: { proposal: { en, zh }, accepts: [] } });
    await tx.lobbySeat.updateMany({ where: { lobbyId }, data: { signedAt: null } });
    await note(tx, lobbyId, "proposal", { topic: t!.key, en: en!, zh: zh! });
  });
  toContract(locale, lobbyId);
}

/** Sign the team contract (a house agreement, not a legal contract). Everyone signed → group viewing. */
export async function signContract(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const m = await contractMember(lobbyId);
  if (!m) toContract(locale, lobbyId);
  await db.$transaction(async (tx) => {
    if (await tx.lobbyTopic.count({ where: { lobbyId, agreedAt: null } })) return;
    if (!(await tx.lobbyTopic.count({ where: { lobbyId } }))) return;
    const seat = await tx.lobbySeat.findUnique({ where: { id: m!.seat.id } });
    if (!seat || seat.signedAt) return;
    await tx.lobbySeat.update({ where: { id: seat.id }, data: { signedAt: new Date() } });
    await note(tx, lobbyId, "signed", { name: m!.user.name });
    const unsigned = await tx.lobbySeat.count({ where: { lobbyId, signedAt: null } });
    if (!unsigned) {
      await tx.lobbyRoom.update({ where: { id: lobbyId }, data: { status: "viewing" } });
      await note(tx, lobbyId, "allSigned");
    }
  });
  toContract(locale, lobbyId);
}

// ---------- Phase 4: group viewing, lease, household ----------

async function memberIn(lobbyId: string, statuses: string[]) {
  const user = await getUser();
  if (!user) return null;
  const seat = await db.lobbySeat.findFirst({ where: { lobbyId, userId: user.id, state: "locked" }, include: { lobby: true } });
  return seat && statuses.includes(seat.lobby.status) ? { user, seat, lobby: seat.lobby } : null;
}
const toViewing = (locale: string, id: string, q = "") => redirect(`/${locale}/lobbies/${id}/viewing${q}`);
const toHome = (locale: string, id: string, q = "") => redirect(`/${locale}/lobbies/${id}/home${q}`);

/** Suggest a viewing time (Taiwan time). The one who suggests it can come. */
export async function proposeSlot(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const m = await memberIn(lobbyId, ["viewing"]);
  if (!m || m.lobby.viewingAt) toViewing(locale, lobbyId);
  const date = String(form.get("date") ?? ""), time = String(form.get("time") ?? "");
  const startsAt = new Date(`${date}T${time}:00+08:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || isNaN(+startsAt) || startsAt < new Date() || startsAt.getTime() - Date.now() > 60 * 864e5)
    toViewing(locale, lobbyId, "?e=slot");
  if ((await db.lobbySlot.count({ where: { lobbyId } })) >= 8) toViewing(locale, lobbyId, "?e=slots");
  await db.lobbySlot.create({ data: { lobbyId, startsAt, votes: [m!.user.id], createdBy: m!.user.id } });
  toViewing(locale, lobbyId);
}

/** "I can come" / "I can't" for a suggested time. */
export async function voteSlot(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const m = await memberIn(lobbyId, ["viewing"]);
  if (!m || m.lobby.viewingAt) toViewing(locale, lobbyId);
  const slot = await db.lobbySlot.findFirst({ where: { id: String(form.get("slotId")), lobbyId } });
  if (slot) {
    const votes = slot.votes.includes(m!.user.id) ? slot.votes.filter((v) => v !== m!.user.id) : [...slot.votes, m!.user.id];
    await db.lobbySlot.update({ where: { id: slot.id }, data: { votes } });
  }
  toViewing(locale, lobbyId);
}

/** The host asked the landlord and the landlord said yes: this is the viewing time. */
export async function confirmSlot(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const m = await memberIn(lobbyId, ["viewing"]);
  if (!m || m.lobby.hostId !== m.user.id || m.lobby.viewingAt) toViewing(locale, lobbyId);
  const slot = await db.lobbySlot.findFirst({ where: { id: String(form.get("slotId")), lobbyId } });
  if (!slot) toViewing(locale, lobbyId);
  await db.$transaction(async (tx) => {
    await tx.lobbyRoom.update({ where: { id: lobbyId }, data: { viewingAt: slot!.startsAt } });
    await note(tx, lobbyId, "viewingSet", { when: slot!.startsAt.toISOString() });
  });
  toViewing(locale, lobbyId);
}

/** After the viewing: still in. Everyone in → lease with the landlord (off Flatmate). */
export async function stillIn(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const m = await memberIn(lobbyId, ["viewing"]);
  if (!m || !m.lobby.viewingAt || m.lobby.viewingAt > new Date() || m.seat.finalAt) toViewing(locale, lobbyId);
  await db.$transaction(async (tx) => {
    await tx.lobbySeat.update({ where: { id: m!.seat.id }, data: { finalAt: new Date() } });
    await note(tx, lobbyId, "stillIn", { name: m!.user.name });
    if (!(await tx.lobbySeat.count({ where: { lobbyId, finalAt: null } }))) {
      await tx.lobbyRoom.update({ where: { id: lobbyId }, data: { status: "leasing" } });
      await note(tx, lobbyId, "allIn");
    }
  });
  toViewing(locale, lobbyId);
}

/** The lease is signed with the landlord and the group moved in. */
export async function movedIn(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const m = await memberIn(lobbyId, ["leasing"]);
  if (!m) toViewing(locale, lobbyId);
  const day = new Date(`${String(form.get("date") ?? "")}T00:00:00+08:00`);
  if (isNaN(+day) || Math.abs(day.getTime() - Date.now()) > 90 * 864e5) toViewing(locale, lobbyId, "?e=date");
  await db.$transaction(async (tx) => {
    await tx.lobbyRoom.update({ where: { id: lobbyId }, data: { status: "moved_in", movedInAt: day } });
    await tx.lobbyQueue.deleteMany({ where: { lobbyId } }); // the old queue was for the lobby, not the household
    await note(tx, lobbyId, "movedIn");
  });
  toHome(locale, lobbyId);
}

/** 1 month's notice. The seat reopens; the leaver pays their share until it's taken or the notice ends. */
export async function giveNotice(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const m = await memberIn(lobbyId, ["moved_in"]);
  if (!m || m.seat.noticeAt) toHome(locale, lobbyId);
  if (form.get("confirm") !== "yes") toHome(locale, lobbyId, "?confirm=notice");
  const now = new Date();
  const leaveOn = new Date(now.getTime() + NOTICE_DAYS * 864e5);
  await db.$transaction(async (tx) => {
    await tx.lobbySeat.update({ where: { id: m!.seat.id }, data: { noticeAt: now, leaveOn } });
    await note(tx, lobbyId, "notice", { name: m!.user.name, seat: m!.seat.number, date: leaveOn.toISOString() });
  });
  toHome(locale, lobbyId);
}

/** A member accepts someone from the queue for the reopened seat. */
export async function acceptApplicant(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const m = await memberIn(lobbyId, ["moved_in"]);
  if (!m || m.seat.noticeAt) toHome(locale, lobbyId);
  const q = await db.lobbyQueue.findUnique({ where: { lobbyId_userId: { lobbyId, userId: String(form.get("userId")) } } });
  if (q && !q.accepts.includes(m!.user.id)) {
    await db.lobbyQueue.update({ where: { lobbyId_userId: { lobbyId, userId: q.userId } }, data: { accepts: [...q.accepts, m!.user.id] } });
  }
  toHome(locale, lobbyId);
}

/** Accepted by everyone staying: sign the same agreement and take the seat. The leaver stops paying from now. */
export async function takeOverSeat(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  await db.$transaction(async (tx) => {
    const lobby = await tx.lobbyRoom.findUnique({ where: { id: lobbyId }, include: { seats: { include: { user: { select: { name: true } } } } } });
    const q = await tx.lobbyQueue.findUnique({ where: { lobbyId_userId: { lobbyId, userId: user.id } } });
    const mine = await tx.lobbyAnswer.findUnique({ where: { lobbyId_userId: { lobbyId, userId: user.id } } });
    if (!lobby || lobby.status !== "moved_in" || !q || !mine?.doneAt) return;
    const staying = lobby.seats.filter((s) => s.userId && !s.leaveOn);
    if (!staying.every((s) => q.accepts.includes(s.userId!))) return;
    const seat = lobby.seats.find((s) => !s.userId) ?? lobby.seats.filter((s) => s.leaveOn).sort((a, b) => +a.leaveOn! - +b.leaveOn!)[0];
    if (!seat) return;
    if (seat.userId) {
      await tx.lobbyAnswer.deleteMany({ where: { lobbyId, userId: seat.userId } });
      await note(tx, lobbyId, "handover", { name: seat.user?.name ?? "", seat: seat.number });
    }
    const now = new Date();
    await tx.lobbySeat.update({ where: { id: seat.id }, data: { userId: user.id, state: "locked", joinedAt: now, lockedAt: now, signedAt: now, finalAt: now, noticeAt: null, leaveOn: null, deadline: null } });
    await tx.lobbyQueue.delete({ where: { lobbyId_userId: { lobbyId, userId: user.id } } });
    await note(tx, lobbyId, "newcomer", { name: user.name, seat: seat.number });
  });
  toHome(locale, lobbyId);
}

/** Monthly 10-minute check-in. Private; the group sees counts and, with the AI gateway, suggested changes. */
export async function submitCheckin(form: FormData) {
  const locale = loc(form);
  const lobbyId = String(form.get("lobbyId"));
  const m = await memberIn(lobbyId, ["moved_in"]);
  if (!m) toHome(locale, lobbyId);
  const quiet = String(form.get("quiet")), rota = String(form.get("rota"));
  if (!["yes", "mostly", "no"].includes(quiet) || !["yes", "no"].includes(rota)) toHome(locale, lobbyId, "?checkin=1&e=missing");
  const change = String(form.get("change") ?? "").trim().slice(0, 500);
  const period = periodOf();
  await db.lobbyCheckin.upsert({
    where: { lobbyId_userId_period: { lobbyId, userId: m!.user.id, period } },
    create: { lobbyId, userId: m!.user.id, period, answers: { quiet, rota, change } },
    update: { answers: { quiet, rota, change } },
  });
  const members = await db.lobbySeat.findMany({ where: { lobbyId, userId: { not: null } }, select: { userId: true } });
  const done = await db.lobbyCheckin.findMany({ where: { lobbyId, period } });
  if (members.every((s) => done.some((c) => c.userId === s.userId)) && done.length === members.length) {
    const a = done.map((c) => c.answers as { quiet: string; rota: string; change?: string });
    await db.$transaction(async (tx) => note(tx, lobbyId, "checkinDone", { n: a.length, quietNo: a.filter((x) => x.quiet === "no").length, rotaNo: a.filter((x) => x.rota === "no").length }));
    const wishes = a.map((x) => x.change).filter(Boolean);
    if (wishes.length && AI_ENABLED) {
      const r = await chatJson<{ en?: string; zh?: string }>(
        "You moderate a flatshare household in Taiwan. From these anonymous monthly check-in notes, suggest at most two small, concrete changes " +
          "to their house agreement. Never quote anyone or reveal who said what; neutral and kind; no money through the platform. " +
          'Answer as JSON: {"en": "<suggestion in English>", "zh": "<the same in Traditional Chinese (Taiwan)>"}',
        JSON.stringify({ notes: wishes }),
        { timeoutMs: 45_000 },
      );
      if (r?.en && r?.zh) await db.$transaction(async (tx) => note(tx, lobbyId, "checkinAi", { en: r.en!.slice(0, 400), zh: r.zh!.slice(0, 300) }));
    }
  }
  toHome(locale, lobbyId);
}
