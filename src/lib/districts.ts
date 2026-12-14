import { placeLabel } from "./place-names";

// Launch area: Taipei + the New Taipei districts around it. Centroids are approximate (map fallback only).
export type District = { id: string; zh: string; en: string; city: "taipei" | "newtaipei"; lat: number; lng: number };

export const DISTRICTS: District[] = [
  { id: "daan", zh: "大安區", en: "Da'an", city: "taipei", lat: 25.0263, lng: 121.5436 },
  { id: "zhongzheng", zh: "中正區", en: "Zhongzheng", city: "taipei", lat: 25.0324, lng: 121.518 },
  { id: "xinyi", zh: "信義區", en: "Xinyi", city: "taipei", lat: 25.033, lng: 121.5654 },
  { id: "zhongshan", zh: "中山區", en: "Zhongshan", city: "taipei", lat: 25.0685, lng: 121.5266 },
  { id: "songshan", zh: "松山區", en: "Songshan", city: "taipei", lat: 25.05, lng: 121.577 },
  { id: "datong", zh: "大同區", en: "Datong", city: "taipei", lat: 25.0632, lng: 121.513 },
  { id: "wanhua", zh: "萬華區", en: "Wanhua", city: "taipei", lat: 25.0286, lng: 121.4979 },
  { id: "wenshan", zh: "文山區", en: "Wenshan", city: "taipei", lat: 24.9897, lng: 121.5703 },
  { id: "neihu", zh: "內湖區", en: "Neihu", city: "taipei", lat: 25.0697, lng: 121.588 },
  { id: "nangang", zh: "南港區", en: "Nangang", city: "taipei", lat: 25.0383, lng: 121.607 },
  { id: "shilin", zh: "士林區", en: "Shilin", city: "taipei", lat: 25.093, lng: 121.525 },
  { id: "beitou", zh: "北投區", en: "Beitou", city: "taipei", lat: 25.132, lng: 121.501 },
  { id: "banqiao", zh: "板橋區", en: "Banqiao", city: "newtaipei", lat: 25.011, lng: 121.459 },
  { id: "yonghe", zh: "永和區", en: "Yonghe", city: "newtaipei", lat: 25.008, lng: 121.515 },
  { id: "zhonghe", zh: "中和區", en: "Zhonghe", city: "newtaipei", lat: 24.999, lng: 121.499 },
  { id: "xindian", zh: "新店區", en: "Xindian", city: "newtaipei", lat: 24.967, lng: 121.541 },
  { id: "sanchong", zh: "三重區", en: "Sanchong", city: "newtaipei", lat: 25.0615, lng: 121.488 },
  { id: "xinzhuang", zh: "新莊區", en: "Xinzhuang", city: "newtaipei", lat: 25.036, lng: 121.45 },
  { id: "luzhou", zh: "蘆洲區", en: "Luzhou", city: "newtaipei", lat: 25.085, lng: 121.473 },
  { id: "tucheng", zh: "土城區", en: "Tucheng", city: "newtaipei", lat: 24.972, lng: 121.443 },
  { id: "tamsui", zh: "淡水區", en: "Tamsui", city: "newtaipei", lat: 25.17, lng: 121.44 },
  { id: "xizhi", zh: "汐止區", en: "Xizhi", city: "newtaipei", lat: 25.063, lng: 121.658 },
  { id: "linkou", zh: "林口區", en: "Linkou", city: "newtaipei", lat: 25.077, lng: 121.392 },
];

export const districtById = (id: string | null | undefined) => DISTRICTS.find((d) => d.id === id);
export const districtName = (id: string | null | undefined, locale: string) => {
  const d = districtById(id);
  if (d) return locale === "en" ? d.en : d.zh;
  return id?.includes("|") ? placeLabel(id, locale) : (id ?? ""); // rooms outside the launch area, from the explorer
};
