"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

function b64ToUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Enable web push for new messages (Android; iOS 16.4+ only when installed to the home screen). */
export default function PushToggle({ publicKey, compact = false }: { publicKey: string; compact?: boolean }) {
  const t = useTranslations("push");
  const [state, setState] = useState<"unknown" | "unsupported" | "ios" | "off" | "on" | "denied">("unknown");

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState(ios && !standalone ? "ios" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })();
  }, []);

  async function enable() {
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return setState("denied");
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(publicKey) });
    await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
    setState("on");
  }

  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setState("off");
  }

  if (compact && state !== "off") return null;
  if (state === "unknown") return null;
  return (
    <div className={compact ? "mb-3 flex items-center justify-between gap-2 rounded-xl bg-teal-50 p-3 text-sm" : "flex flex-col gap-2 text-sm"}>
      <span>{t(state)}</span>
      {state === "off" && <button onClick={enable} className="btn-primary shrink-0 text-sm">{t("enable")}</button>}
      {state === "on" && <button onClick={disable} className="btn self-start text-sm">{t("disable")}</button>}
    </div>
  );
}
