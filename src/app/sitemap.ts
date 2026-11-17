import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { PUBLIC_URL } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const listings = await db.listing.findMany({ where: { status: "active", demo: false }, select: { id: true, updatedAt: true } });
  const pages = ["", "/search", "/safety", "/privacy", "/terms"];
  return [
    ...pages.flatMap((p) => ["zh-TW", "en"].map((l) => ({ url: `${PUBLIC_URL}/${l}${p}` }))),
    ...listings.flatMap((x) => ["zh-TW", "en"].map((l) => ({ url: `${PUBLIC_URL}/${l}/listings/${x.id}`, lastModified: x.updatedAt }))),
  ];
}
