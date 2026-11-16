import "server-only";

/** Sends an email via Resend if RESEND_API_KEY is set, otherwise logs it. Returns true if sent. */
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[email not configured] to=${to} subject=${subject}`);
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "Roomie TW <noreply@example.com>",
      to: [to],
      subject,
      text,
    }),
  });
  if (!res.ok) console.error("resend error", res.status, await res.text());
  return res.ok;
}
