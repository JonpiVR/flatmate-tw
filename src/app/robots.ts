import type { MetadataRoute } from "next";
import { PUBLIC_URL } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/*/messages", "/*/settings", "/*/admin", "/*/me"] },
    sitemap: `${PUBLIC_URL}/sitemap.xml`,
  };
}
