// Rule-based scam signals (Chinese + English). Used on the server (AI safety check) and in the chat (live warning),
// so this file must stay free of server-only imports.

export type RiskSignalId =
  | "deposit_first"
  | "off_platform"
  | "payment_method"
  | "urgency"
  | "no_viewing"
  | "id_documents"
  | "too_good";

export type RiskSignal = { id: RiskSignalId; weight: number; evidence: string };

const PATTERNS: { id: Exclude<RiskSignalId, "too_good">; weight: number; re: RegExp }[] = [
  {
    id: "deposit_first",
    weight: 3,
    re: /((先|預先|提前).{0,8}(付|匯|轉|繳).{0,8}(訂金|押金|定金|保證金))|((訂金|押金|定金).{0,10}(保留|留房))|(deposit.{0,40}(before|first|to (hold|reserve|keep)))|(deposit.{0,60}\b(hold|reserve|keep) (it|the room)\b)|(hold the room)|(pay.{0,20}(before|without).{0,20}(view|visit|seeing))/i,
  },
  {
    id: "payment_method",
    weight: 3,
    re: /(匯款|轉帳|西聯|western union|bank transfer|wire transfer|gift ?card|點數卡|crypto|usdt|transfer.{0,40}(to my|my (bank )?account)|bitcoin|比特幣|paypal friends)/i,
  },
  {
    id: "no_viewing",
    weight: 2,
    re: /(無法看房|不能看房|不用看房|人在國外|在國外|出國中|鑰匙寄|(can'?t|cannot|unable to|no need to) (view|visit|see|show)|i am (abroad|overseas)|currently (abroad|overseas)|send (you )?the keys?)/i,
  },
  {
    id: "off_platform",
    weight: 2,
    re: /((加|add|私訊|聯絡).{0,10}(line|賴|whatsapp|telegram|wechat|微信))|(line ?id)|(contact me (on|via) (line|whatsapp|telegram|wechat))/i,
  },
  {
    id: "id_documents",
    weight: 2,
    re: /((身分證|護照|居留證|passport|id card|arc).{0,15}(照片|影本|拍照|傳|copy|photo|scan|send))|((send|傳).{0,25}(身分證|護照|居留證|passport|id card|arc))/i,
  },
  {
    id: "urgency",
    weight: 1,
    re: /(今天(就|內)|馬上|立刻|先搶先贏|很多人(在)?問|快沒了|urgent|today only|first come|many people (are )?(asking|interested)|act fast|right now)/i,
  },
];

/** Finds rule-based scam signals in a text. Each signal keeps a short evidence snippet. */
export function findRiskSignals(text: string): RiskSignal[] {
  const out: RiskSignal[] = [];
  for (const p of PATTERNS) {
    const m = text.match(p.re);
    if (!m || m.index === undefined) continue;
    const start = Math.max(0, m.index - 20);
    const end = Math.min(text.length, m.index + m[0].length + 20);
    const evidence = `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`;
    out.push({ id: p.id, weight: p.weight, evidence });
  }
  return out;
}

/** Signals that should trigger a warning inside the chat (money and moving off the platform). */
export function chatWarning(text: string): RiskSignalId | null {
  const s = findRiskSignals(text).find((x) => x.id === "deposit_first" || x.id === "payment_method" || x.id === "off_platform" || x.id === "id_documents");
  return s?.id ?? null;
}

/** A bank account number together with a payment/deposit request – blocked in the chat. */
export function paymentRequest(text: string) {
  const account = /(\(?\d{3}\)?[\s-]?)?\d{4}[\s-]?\d{4}[\s-]?\d{2,6}/.test(text) || /(帳號|account (no|number)|acct)/i.test(text);
  const ask = findRiskSignals(text).some((s) => s.id === "payment_method" || s.id === "deposit_first");
  return account && ask;
}
