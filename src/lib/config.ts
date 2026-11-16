export const PUBLIC_URL = (process.env.PUBLIC_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "./data/uploads";
/** Without an email provider, login links can be shown on screen (closed testing only, never for admins). */
export const DEV_LOGIN_LINKS = process.env.DEV_LOGIN_LINKS === "1" && !process.env.RESEND_API_KEY;
export const LINE_LOGIN_ENABLED = !!(process.env.LINE_CHANNEL_ID && process.env.LINE_CHANNEL_SECRET);
export const PUSH_ENABLED = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const MAX_PHOTOS = 10;
