import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { deleteImage, imageUrl, MAX_UPLOAD_BYTES, saveImage } from "@/lib/uploads";

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || file.size > MAX_UPLOAD_BYTES) return Response.json({ error: "file" }, { status: 400 });
  let name: string;
  try {
    name = await saveImage(Buffer.from(await file.arrayBuffer()), 512);
  } catch {
    return Response.json({ error: "image" }, { status: 400 });
  }
  const old = user.avatarUrl?.match(/\/api\/img\/([a-f0-9]{24})\.webp/)?.[1];
  if (old) await deleteImage(old);
  const url = imageUrl(name);
  await db.user.update({ where: { id: user.id }, data: { avatarUrl: url, verifiedPhotoAt: null } }); // a new photo needs a new selfie check
  return Response.json({ url });
}
