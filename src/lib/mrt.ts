import data from "@/data/mrt.json";

export type MrtLine = { id: string; zh: string; en: string; color: string };
export type MrtStation = { id: string; zh: string; en: string; lat: number; lng: number; lines: string[] };

export const MRT_LINES = data.lines as MrtLine[];
export const MRT_STATIONS = (data.stations as MrtStation[]).slice().sort((a, b) => a.en.localeCompare(b.en));

export const stationById = (id: string | null | undefined) => MRT_STATIONS.find((s) => s.id === id);
export const stationName = (id: string | null | undefined, locale: string) => {
  const s = stationById(id);
  return s ? (locale === "en" ? s.en : s.zh) : "";
};
export const lineById = (id: string) => MRT_LINES.find((l) => l.id === id);
