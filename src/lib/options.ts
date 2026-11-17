// Fixed option sets. Keys are stored in the DB; labels live in messages/*.json under "opt.<field>.<key>".
// Ordinal fields are ordered from one extreme to the other (used by the compatibility score).
export const SLEEP = ["early", "normal", "late"] as const;
export const COOKING = ["rarely", "sometimes", "often"] as const;
export const GUESTS = ["rarely", "sometimes", "often"] as const;
export const NOISE = ["quiet", "moderate", "lively"] as const;
export const WFH = ["never", "sometimes", "often"] as const;
export const SMOKING = ["no", "outside", "yes"] as const;
export const PETS = ["no", "ok", "have"] as const; // no = doesn't want pets around
export const LANGUAGES = ["zh", "en", "nan", "ja", "ko", "de", "fr", "es", "vi", "id", "other"] as const;
export const GENDERS = ["female", "male", "diverse"] as const;
export const AGE_RANGES = ["u20", "20_24", "25_29", "30_34", "35_39", "40p"] as const;
export const SHARED_SPACES = ["kitchen", "living_room", "washing_machine", "fridge", "balcony", "rooftop"] as const;
export const HOUSEHOLD_GENDER = ["any", "female", "male"] as const;
export const CONTRACT_TYPES = ["separate", "sublet_consent", "unclear"] as const;
export const REPORT_REASONS = ["scam", "fake", "offensive", "discrimination", "spam", "other"] as const;

export type Option<T extends readonly string[]> = T[number];
export const isOneOf = <T extends readonly string[]>(arr: T, v: unknown): v is T[number] =>
  typeof v === "string" && (arr as readonly string[]).includes(v);
