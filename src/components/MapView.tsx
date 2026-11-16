"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type MapPoint = { id: string; lat: number; lng: number; label: string; href: string };

/** OpenStreetMap with approximate areas (circles, never exact pins). */
export default function MapView({ points, height = 420, single = false }: { points: MapPoint[]; height?: number; single?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !ref.current) return;
      map = L.map(ref.current, { scrollWheelZoom: !single, attributionControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      const layers = points.map((p) => {
        const c = L.circle([p.lat, p.lng], { radius: 300, color: "#0f766e", fillColor: "#14b8a6", fillOpacity: 0.25, weight: 2 });
        if (!single) {
          const a = document.createElement("a");
          a.href = p.href;
          a.textContent = p.label;
          a.style.fontWeight = "600";
          c.bindPopup(a);
        }
        return c.addTo(map!);
      });
      if (points.length === 1) map.setView([points[0].lat, points[0].lng], 15);
      else if (points.length) map.fitBounds(L.featureGroup(layers).getBounds().pad(0.15));
      else map.setView([25.033, 121.5654], 12);
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [points, single]);
  return <div ref={ref} style={{ height }} className="z-0 w-full overflow-hidden rounded-2xl border border-stone-200" />;
}
