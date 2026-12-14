// Fixed English names for places and room types in Taiwanese room posts. No imports, so any module can use it.
export const CITIES: Record<string, string> = {
  台北: "Taipei", 臺北: "Taipei", 新北: "New Taipei", 桃園: "Taoyuan", 新竹: "Hsinchu", 台中: "Taichung", 臺中: "Taichung",
  台南: "Tainan", 臺南: "Tainan", 高雄: "Kaohsiung", 基隆: "Keelung", 宜蘭: "Yilan", 花蓮: "Hualien", 嘉義: "Chiayi",
  苗栗: "Miaoli", 彰化: "Changhua", 南投: "Nantou", 雲林: "Yunlin", 屏東: "Pingtung", 台東: "Taitung", 臺東: "Taitung",
};
export const AREAS: Record<string, string> = {
  林口: "Linkou", 龜山: "Guishan", 中壢: "Zhongli", 淡水: "Tamsui", 永和: "Yonghe", 中和: "Zhonghe", 板橋: "Banqiao",
  園區: "Science Park", 清大: "near NTHU", 交大: "near NYCU", 成大: "near NCKU", 東區: "East District", 西區: "West District",
  南區: "South District", 北區: "North District", 中區: "Central District", 西屯: "Xitun", 南屯: "Nantun", 北屯: "Beitun",
  龍井: "Longjing", 逢甲: "near Feng Chia", 公館: "Gongguan", 新莊: "Xinzhuang", 三重: "Sanchong", 新店: "Xindian",
  土城: "Tucheng", 蘆洲: "Luzhou", 汐止: "Xizhi", 竹北: "Zhubei", 東門: "Dongmen", 安平: "Anping", 永康: "Yongkang",
  前鎮: "Qianzhen", 苓雅: "Lingya", 三民: "Sanmin", 鳳山: "Fengshan", 左營: "Zuoying", 鼓山: "Gushan", 新興: "Xinxing",
};
export const KINDS: Record<string, string> = {
  獨立套房: "Studio (own bathroom)", 分租套房: "Room with own bathroom", 雅房: "Room (shared bathroom)",
  樓中樓: "Loft", 整層住家: "Whole apartment", 套房: "Studio",
};

export const translate = (map: Record<string, string>, raw: string | null | undefined) =>
  raw ? map[raw.trim()] ?? map[raw.trim().replace(/[區市]$/, "")] ?? null : null;

/** "台中|東區" (stored for rooms outside the launch districts) → "Taichung · East District" or "台中 · 東區". */
export function placeLabel(stored: string, locale: string) {
  const [city, area] = stored.split("|");
  if (locale !== "en") return [city, area].filter(Boolean).join(" · ");
  return [translate(CITIES, city) ?? city, translate(AREAS, area) ?? area].filter(Boolean).join(" · ");
}
