import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { MAX_PHOTOS } from "@/lib/config";
import { imageUrl, MAX_UPLOAD_BYTES, saveImage } from "@/lib/uploads";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  const l = await db.listing.findUnique({ where: { id }, include: { _count: { select: { photos: true } } } });
  if (!l || (l.ownerId !== user.id && user.role !== "admin")) return Response.json({ error: "forbidden" }, { status: 403 });
  if (l._count.photos >= MAX_PHOTOS) return Response.json({ error: "max" }, { status: 400 });
  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || file.size > MAX_UPLOAD_BYTES) return Response.json({ error: "file" }, { status: 400 });
  let name: string;
  try {
    name = await saveImage(Buffer.from(await file.arrayBuffer()));
  } catch {
    return Response.json({ error: "image" }, { status: 400 });
  }
  const p = await db.listingPhoto.create({ data: { listingId: id, url: name, order: l._count.photos } });
  return Response.json({ id: p.id, thumb: imageUrl(name, true) });
}
