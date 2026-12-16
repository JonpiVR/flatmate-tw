import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { areaName } from "@/lib/zh-terms";

// Calendar file for the confirmed group viewing (members only). Only the approximate area, never the address.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return new Response("Not found", { status: 404 });
  const lobby = await db.lobbyRoom.findUnique({ where: { id }, include: { flat: { select: { districtRaw: true, city: true, title: true } }, seats: { select: { userId: true } } } });
  if (!lobby?.viewingAt || !lobby.seats.some((s) => s.userId === user.id)) return new Response("Not found", { status: 404 });
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  const area = areaName(lobby.flat.districtRaw, "zh-TW") ?? lobby.flat.city ?? "";
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Flatmate//Lobby//EN", "BEGIN:VEVENT",
    `UID:viewing-${lobby.id}@flatmate`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(lobby.viewingAt)}`, `DTEND:${stamp(new Date(lobby.viewingAt.getTime() + 30 * 60e3))}`,
    `SUMMARY:${esc(`Flatmate 看房 / Flat viewing: ${lobby.flat.title}`)}`, `LOCATION:${esc(area)}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="viewing.ics"' } });
}
