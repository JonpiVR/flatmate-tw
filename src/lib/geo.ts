import "server-only";
import { createHash } from "node:crypto";
import { districtById } from "./districts";
import { stationById } from "./mrt";

/** Public map position: rounded to ~500 m grid plus a stable per-listing offset, so the exact address can't be derived. */
export function approximate(lat: number, lng: number, seed: string) {
  const h = createHash("sha256").update(seed).digest();
  const jitter = (b: number) => ((b / 255) - 0.5) * 0.004; // ±200 m
  const round = (v: number) => Math.round(v / 0.005) * 0.005;
  return { lat: round(lat) + jitter(h[0]), lng: round(lng) + jitter(h[1]) };
}

/** Geocode a Taiwanese address with OpenStreetMap Nominatim (low volume, server side). */
export async function geocode(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=tw&q=${encodeURIComponent(address)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "flatmate-tw/0.1 (university project)", "Accept-Language": "zh-TW" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { lat: string; lon: string }[];
    return j[0] ? { lat: parseFloat(j[0].lat), lng: parseFloat(j[0].lon) } : null;
  } catch {
    return null;
  }
}

/** Best known position: address → MRT station → district centre. */
export async function locate(address: string | null, stationId: string | null, districtId: string) {
  if (address && address.trim().length > 4) {
    const g = await geocode(address);
    if (g) return g;
  }
  const s = stationById(stationId);
  if (s) return { lat: s.lat, lng: s.lng };
  const d = districtById(districtId);
  return d ? { lat: d.lat, lng: d.lng } : null;
}
