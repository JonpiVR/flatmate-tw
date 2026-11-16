import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { UPLOAD_DIR } from "./config";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

/** Stores an image as resized WebP (large + thumbnail, EXIF/GPS stripped). Returns the base name. */
export async function saveImage(buf: Buffer, maxSize = 1600): Promise<string> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = randomBytes(12).toString("hex");
  const img = sharp(buf, { failOn: "error" }).rotate(); // apply EXIF orientation, metadata is dropped
  const large = await img.clone().resize(maxSize, maxSize, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  const thumb = await img.clone().resize(480, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
  await writeFile(path.join(UPLOAD_DIR, `${name}.webp`), large);
  await writeFile(path.join(UPLOAD_DIR, `${name}_t.webp`), thumb);
  return name;
}

export async function deleteImage(name: string) {
  if (!/^[a-f0-9]{24}$/.test(name)) return;
  for (const f of [`${name}.webp`, `${name}_t.webp`]) await unlink(path.join(UPLOAD_DIR, f)).catch(() => {});
}

export const imageUrl = (name: string, thumb = false) => `/api/img/${name}${thumb ? "_t" : ""}.webp`;
