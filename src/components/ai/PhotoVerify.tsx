"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

// Dating-app style photo verification, done entirely in the browser:
// 1) liveness – the user follows a random pose challenge (look straight, smile, turn left/right),
// 2) face match – the live face is compared with the profile photo (128-d face embeddings, Euclidean distance).
// The camera image never leaves the device; only the result (match + distance) is sent to the server.

type Step = "front" | "smile" | "left" | "right";
type Phase = "intro" | "loading" | "live" | "matching" | "passed" | "failed" | "error";
export const MATCH_THRESHOLD = 0.55;

type FaceApi = typeof import("@vladmandic/face-api");

function randomChallenge(): Step[] {
  const pool: Step[] = ["smile", "left", "right"];
  const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
  const b = pool[Math.floor(Math.random() * pool.length)];
  return ["front", a, b];
}

export default function PhotoVerify({ avatarUrl, already }: { avatarUrl: string; already: boolean }) {
  const t = useTranslations("ai.verify");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const api = useRef<FaceApi | null>(null);
  const running = useRef(false);
  const [phase, setPhase] = useState<Phase>("intro");
  const [steps, setSteps] = useState<Step[]>([]);
  const [idx, setIdx] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => () => stop(), []);

  function stop() {
    running.current = false;
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
  }

  async function start() {
    setErr(null);
    setPhase("loading");
    try {
      if (!api.current) {
        const faceapi = await import("@vladmandic/face-api");
        const uri = "/models/face";
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(uri),
          faceapi.nets.faceLandmark68Net.loadFromUri(uri),
          faceapi.nets.faceRecognitionNet.loadFromUri(uri),
          faceapi.nets.faceExpressionNet.loadFromUri(uri),
        ]);
        api.current = faceapi;
      }
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 }, audio: false });
      video.current!.srcObject = stream.current;
      await video.current!.play();
      const ch = randomChallenge();
      setSteps(ch);
      setIdx(0);
      setPhase("live");
      void loop(ch);
    } catch (e) {
      stop();
      setErr((e as Error).name === "NotAllowedError" ? t("errCamera") : t("errLoad"));
      setPhase("error");
    }
  }

  async function loop(ch: Step[]) {
    const faceapi = api.current!;
    const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
    const live: Float32Array[] = [];
    let step = 0;
    let hold = 0; // frames the pose was held
    running.current = true;
    while (running.current && step < ch.length) {
      const r = await faceapi.detectSingleFace(video.current!, opts).withFaceLandmarks().withFaceExpressions().withFaceDescriptor();
      if (!r) {
        setHint(t("noFace"));
        hold = 0;
        await new Promise((res) => setTimeout(res, 150));
        continue;
      }
      const p = r.landmarks.positions;
      // head turn: where the nose tip sits between the two ends of the jaw line (0.5 = straight)
      const yaw = (p[30].x - p[0].x) / (p[16].x - p[0].x);
      const happy = r.expressions.happy;
      const want = ch[step];
      // the raw camera image is not mirrored: turning to your left moves the nose to the image's right
      const ok =
        want === "front" ? Math.abs(yaw - 0.5) < 0.08 && happy < 0.6 :
        want === "smile" ? happy > 0.8 :
        want === "left" ? yaw > 0.64 :
        yaw < 0.36;
      if (want === "front" && ok) live.push(r.descriptor);
      setHint(ok ? t("hold") : null);
      hold = ok ? hold + 1 : 0;
      if (hold >= (want === "front" ? 4 : 3)) {
        step += 1;
        hold = 0;
        setIdx(step);
      }
      await new Promise((res) => setTimeout(res, 120));
    }
    if (!running.current) return;
    stop();
    await compare(live);
  }

  async function compare(live: Float32Array[]) {
    setPhase("matching");
    const faceapi = api.current!;
    try {
      const img = await faceapi.fetchImage(avatarUrl);
      const ref = await faceapi.detectSingleFace(img, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.4 })).withFaceLandmarks().withFaceDescriptor();
      if (!ref) {
        setErr(t("errNoFaceInPhoto"));
        setPhase("failed");
        return;
      }
      const d = live.reduce((a, x) => a + faceapi.euclideanDistance(x, ref.descriptor), 0) / live.length;
      setDistance(d);
      const match = d < MATCH_THRESHOLD;
      const res = await fetch("/api/me/verify-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ distance: d, match }),
      });
      setPhase(match && res.ok ? "passed" : "failed");
    } catch {
      setErr(t("errLoad"));
      setPhase("error");
    }
  }

  const POSE_ICON: Record<Step, string> = { front: "🙂", smile: "😄", left: "👈", right: "👉" };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
        <div className="card flex flex-col items-center gap-2 p-3 text-center text-xs text-stone-500">
          <img src={avatarUrl} alt="" className="h-32 w-32 rounded-xl object-cover" />
          {t("profilePhoto")}
        </div>
        <div className="relative overflow-hidden rounded-2xl bg-stone-900">
          {/* mirrored like a mirror – feels natural for selfies */}
          <video ref={video} playsInline muted className={`aspect-[4/3] w-full -scale-x-100 object-cover ${phase === "live" || phase === "loading" ? "" : "hidden"}`} />
          {phase !== "live" && phase !== "loading" && (
            <div className="flex aspect-[4/3] items-center justify-center p-6 text-center text-5xl text-white">
              {phase === "passed" ? "✅" : phase === "failed" ? "❌" : phase === "matching" ? "🔍" : "📷"}
            </div>
          )}
          {phase === "live" && steps[idx] && (
            <div className="absolute inset-x-0 bottom-0 bg-black/60 p-3 text-center text-white">
              <div className="text-3xl">{POSE_ICON[steps[idx]]}</div>
              <div className="font-semibold">{t(`pose.${steps[idx]}`)}</div>
              <div className="text-xs opacity-80">{hint ?? t("stepOf", { n: idx + 1, total: steps.length })}</div>
            </div>
          )}
          {phase === "loading" && <div className="absolute inset-0 flex items-center justify-center text-white">{t("loading")}</div>}
        </div>
      </div>

      {phase === "live" && (
        <ol className="flex gap-2 text-xs">
          {steps.map((s, i) => (
            <li key={i} className={`flex-1 rounded-lg p-2 text-center ${i < idx ? "bg-teal-700 text-white" : i === idx ? "bg-teal-100 text-teal-900 ring-1 ring-teal-400" : "bg-stone-100 text-stone-500"}`}>
              {POSE_ICON[s]} {t(`pose.${s}`)}
            </li>
          ))}
        </ol>
      )}

      {(phase === "intro" || phase === "error" || phase === "failed") && (
        <button onClick={start} className="btn-primary py-3">📷 {phase === "intro" ? (already ? t("again") : t("start")) : t("retry")}</button>
      )}
      {phase === "matching" && <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{t("matching")}</p>}
      {phase === "passed" && <p className="rounded-xl bg-emerald-50 p-4 font-medium text-emerald-900">✅ {t("passed")}</p>}
      {phase === "failed" && !err && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-900">❌ {t("failed")}</p>}
      {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{err}</p>}
      {distance !== null && (
        <p className="text-xs text-stone-500">{t("distance", { d: distance.toFixed(2), th: MATCH_THRESHOLD })}</p>
      )}
    </div>
  );
}
