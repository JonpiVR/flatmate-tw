import { DISTRICTS } from "./districts";

// Fixed translations for words that appear in Taiwanese room posts. Works without the AI.
const CITIES: Record<string, string> = {
  台北: "Taipei", 臺北: "Taipei", 新北: "New Taipei", 桃園: "Taoyuan", 新竹: "Hsinchu", 台中: "Taichung", 臺中: "Taichung",
  台南: "Tainan", 臺南: "Tainan", 高雄: "Kaohsiung", 基隆: "Keelung", 宜蘭: "Yilan", 花蓮: "Hualien", 嘉義: "Chiayi",
};
const AREAS: Record<string, string> = {
  林口: "Linkou", 龜山: "Guishan", 中壢: "Zhongli", 淡水: "Tamsui", 永和: "Yonghe", 中和: "Zhonghe", 板橋: "Banqiao",
  園區: "Science Park", 清大: "near NTHU", 交大: "near NYCU", 成大: "near NCKU", 東區: "East District", 公館: "Gongguan",
};
const KINDS: Record<string, string> = {
  獨立套房: "Studio (own bathroom)", 分租套房: "Room with own bathroom", 雅房: "Room (shared bathroom)",
  樓中樓: "Loft", 整層住家: "Whole apartment", 套房: "Studio",
};

const lookup = (map: Record<string, string>, raw: string | null) => (raw ? map[raw.trim()] ?? null : null);

export function cityName(raw: string | null, locale: string) {
  return locale === "en" ? lookup(CITIES, raw) ?? raw : raw;
}

export function areaName(raw: string | null, locale: string) {
  if (locale !== "en" || !raw) return raw;
  const r = raw.replace(/區$/, "");
  return DISTRICTS.find((d) => d.zh.replace(/區$/, "") === r)?.en ?? lookup(AREAS, raw) ?? lookup(AREAS, r) ?? raw;
}

export function kindName(raw: string | null, locale: string) {
  return locale === "en" ? lookup(KINDS, raw) ?? raw : raw;
}
