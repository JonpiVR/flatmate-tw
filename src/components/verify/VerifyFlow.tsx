"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { downscale } from "@/lib/client-image";

// Identity check in 3 steps, like dating apps:
// 1) upload a clear photo of your face (becomes the profile photo),
// 2) live camera check with random poses (liveness – proves it's a real person, not a photo),
// 3) AI face match: the live face is compared with the uploaded photo (128-d face embeddings).
// Everything runs in the browser; the camera image is never uploaded. Only "verified yes/no" is saved.

type Pose = "front" | "smile" | "left" | "right";
type Step = "photo" | "camera" | "result";
type FaceApi = typeof import("@vladmandic/face-api");
const MATCH_THRESHOLD = 0.55;
const MODELS = "/models/face";

function randomPoses(): Pose[] {
  const pool: Pose[] = ["smile", "left", "right"];
  const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
  const b = pool[Math.floor(Math.random() * pool.length)];
  return ["front", a, b];
}

let apiPromise: Promise<FaceApi> | null = null;
function loadFaceApi() {
  apiPromise ??= (async () => {
    const faceapi = await import("@vladmandic/face-api");
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODELS),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODELS),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODELS),
      faceapi.nets.faceExpressionNet.loadFromUri(MODELS),
    ]);
    return faceapi;
  })();
  return apiPromise;
}

export default function VerifyFlow({ avatarUrl, verified, next }: { avatarUrl: string | null; verified: boolean; next: string | null }) {
  const t = useTranslations("verify");
  const router = useRouter();
  const [step, setStep] = useState<Step>(verified ? "result" : "photo");
  const [photo, setPhoto] = useState<string | null>(avatarUrl);
  const [photoOk, setPhotoOk] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; distance: number | null } | null>(verified ? { ok: true, distance: null } : null);

  // preload the models while the user is on step 1
  useEffect(() => { void loadFaceApi().catch(() => {}); }, []);

  // step 1: check that the photo shows exactly one face
  async function checkPhoto(url: string) {
    setPhotoOk(null);
    try {
      const faceapi = await loadFaceApi();
      const img = await faceapi.fetchImage(url);
      const faces = await faceapi.detectAllFaces(img, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.4 }));
      setPhotoOk(faces.length === 1);
      if (faces.length !== 1) setErr(faces.length === 0 ? t("photoNoFace") : t("photoManyFaces"));
    } catch {
      setPhotoOk(null);
      setErr(t("errLoad"));
    }
  }
  useEffect(() => { if (photo && !verified) void checkPhoto(photo); }, [photo]); // eslint-disable-line react-hooks/exhaustive-deps

  async function upload(f: File) {
    setBusy(true);
    setErr(null);
    const fd = new FormData();
    fd.append("file", await downscale(f, 1024));
    const res = await fetch("/api/me/avatar", { method: "POST", body: fd });
    setBusy(false);
    if (res.ok) setPhoto((await res.json()).url);
    else setErr(t("uploadError"));
  }

  const steps: Step[] = ["photo", "camera", "result"];
  return (
    <div className="flex flex-col gap-5">
      <ol className="grid grid-cols-3 gap-2 text-center text-xs sm:text-sm">
        {steps.map((s, i) => {
          const idx = steps.indexOf(step);
          return (
            <li key={s} className={`rounded-xl px-2 py-2 ${i < idx ? "bg-teal-700 text-white" : i === idx ? "bg-teal-100 font-semibold text-teal-900 ring-1 ring-teal-400" : "bg-stone-100 text-stone-500"}`}>
              {i + 1}. {t(`step.${s}`)}
            </li>
          );
        })}
      </ol>

      {step === "photo" && (
        <div className="card flex flex-col gap-4 p-5">
          <h2 className="font-semibold">{t("photoTitle")}</h2>
          <p className="text-sm text-stone-600">{t("photoText")}</p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-2xl bg-stone-100 text-4xl">
              {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : "👤"}
            </div>
            <div className="flex flex-col gap-2">
              <label className="btn cursor-pointer">
                {busy ? "…" : photo ? t("photoChange") : t("photoUpload")}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
              </label>
              {photo && photoOk === null && !err && <span className="text-sm text-stone-500">{t("photoChecking")}</span>}
              {photo && photoOk === true && <span className="text-sm text-emerald-700">✅ {t("photoFaceOk")}</span>}
            </div>
          </div>
          {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{err}</p>}
          <button className="btn-primary py-3" disabled={!photoOk} onClick={() => { setErr(null); setStep("camera"); }}>
            {t("next")} →
          </button>
        </div>
      )}

      {step === "camera" && photo && (
        <LiveCheck
          photoUrl={photo}
          onDone={(r) => { setResult(r); setStep("result"); if (r.ok) router.refresh(); }}
          onBack={() => setStep("photo")}
        />
      )}

      {step === "result" && result && (
        <div className={`card flex flex-col items-center gap-3 p-6 text-center ${result.ok ? "ring-1 ring-emerald-200" : "ring-1 ring-red-200"}`}>
          <div className="text-5xl">{result.ok ? "✅" : "❌"}</div>
          <h2 className="text-xl font-bold">{result.ok ? t("okTitle") : t("failTitle")}</h2>
          <p className="max-w-md text-stone-600">{result.ok ? t("okText") : t("failText")}</p>
          {result.distance !== null && (
            <p className="text-xs text-stone-500">{t("distance", { d: result.distance.toFixed(2), th: MATCH_THRESHOLD })}</p>
          )}
          {result.ok ? (
            <button className="btn-primary" onClick={() => router.push(next ?? "/")}>{t("continue")} →</button>
          ) : (
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn-primary" onClick={() => setStep("camera")}>{t("retry")}</button>
              <button className="btn" onClick={() => { setErr(null); setStep("photo"); }}>{t("otherPhoto")}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LiveCheck({ photoUrl, onDone, onBack }: { photoUrl: string; onDone: (r: { ok: boolean; distance: number | null }) => void; onBack: () => void }) {
  const t = useTranslations("verify");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const running = useRef(false);
  const [poses, setPoses] = useState<Pose[]>([]);
  const [idx, setIdx] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "loading" | "live" | "matching">("idle");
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
      const faceapi = await loadFaceApi();
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 }, audio: false });
      video.current!.srcObject = stream.current;
      await video.current!.play();
      const p = randomPoses();
      setPoses(p);
      setIdx(0);
      setPhase("live");
      void loop(faceapi, p);
    } catch (e) {
      stop();
      setPhase("idle");
      setErr((e as Error).name === "NotAllowedError" ? t("errCamera") : t("errLoad"));
    }
  }

  async function loop(faceapi: FaceApi, p: Pose[]) {
    const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
    const live: Float32Array[] = [];
    let i = 0;
    let hold = 0;
    running.current = true;
    while (running.current && i < p.length) {
      const all = await faceapi.detectAllFaces(video.current!, opts).withFaceLandmarks().withFaceExpressions().withFaceDescriptors();
      if (all.length !== 1) {
        setHint(all.length === 0 ? t("noFace") : t("manyFaces"));
        hold = 0;
        await new Promise((r) => setTimeout(r, 150));
        continue;
      }
      const r = all[0];
      const pt = r.landmarks.positions;
      // head turn = where the nose tip sits between both ends of the jaw line (0.5 = straight).
      // The raw camera image is not mirrored: turning to your left moves the nose to the image's right.
      const yaw = (pt[30].x - pt[0].x) / (pt[16].x - pt[0].x);
      const happy = r.expressions.happy;
      const want = p[i];
      const ok =
        want === "front" ? Math.abs(yaw - 0.5) < 0.08 && happy < 0.6 :
        want === "smile" ? happy > 0.8 :
        want === "left" ? yaw > 0.64 : yaw < 0.36;
      if (ok) live.push(r.descriptor); // the same face must be seen during every pose
      setHint(ok ? t("hold") : null);
      hold = ok ? hold + 1 : 0;
      if (hold >= (want === "front" ? 4 : 3)) {
        i += 1;
        hold = 0;
        setIdx(i);
      }
      await new Promise((res) => setTimeout(res, 120));
    }
    if (!running.current) return;
    stop();
    setPhase("matching");
    try {
      const img = await faceapi.fetchImage(photoUrl);
      const ref = await faceapi.detectSingleFace(img, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.4 })).withFaceLandmarks().withFaceDescriptor();
      if (!ref || !live.length) return onDone({ ok: false, distance: null });
      // front-facing frames compare best with a profile photo: use the 5 closest matches
      const ds = live.map((x) => faceapi.euclideanDistance(x, ref.descriptor)).sort((a, b) => a - b).slice(0, 5);
      const d = ds.reduce((a, x) => a + x, 0) / ds.length;
      const match = d < MATCH_THRESHOLD;
      const res = await fetch("/api/me/verify-photo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ distance: d, match }) });
      onDone({ ok: match && res.ok, distance: d });
    } catch {
      setErr(t("errLoad"));
      setPhase("idle");
    }
  }

  const ICON: Record<Pose, string> = { front: "🙂", smile: "😄", left: "👈", right: "👉" };
  return (
    <div className="card flex flex-col gap-4 p-5">
      <h2 className="font-semibold">{t("cameraTitle")}</h2>
      <p className="text-sm text-stone-600">{t("cameraText")}</p>
      <div className="relative overflow-hidden rounded-2xl bg-stone-900">
        <video ref={video} playsInline muted className={`aspect-[4/3] w-full -scale-x-100 object-cover ${phase === "live" || phase === "loading" ? "" : "hidden"}`} />
        {phase !== "live" && phase !== "loading" && (
          <div className="flex aspect-[4/3] items-center justify-center text-6xl">{phase === "matching" ? "🔍" : "📷"}</div>
        )}
        {phase === "loading" && <div className="absolute inset-0 flex items-center justify-center text-white">{t("loading")}</div>}
        {phase === "matching" && <div className="absolute inset-x-0 bottom-0 bg-black/60 p-3 text-center text-white">{t("matching")}</div>}
        {phase === "live" && poses[idx] && (
          <div className="absolute inset-x-0 bottom-0 bg-black/60 p-3 text-center text-white">
            <div className="text-3xl">{ICON[poses[idx]]}</div>
            <div className="font-semibold">{t(`pose.${poses[idx]}`)}</div>
            <div className="text-xs opacity-80">{hint ?? t("stepOf", { n: idx + 1, total: poses.length })}</div>
          </div>
        )}
      </div>
      {phase === "live" && (
        <ol className="flex gap-2 text-xs">
          {poses.map((s, i) => (
            <li key={i} className={`flex-1 rounded-lg p-2 text-center ${i < idx ? "bg-teal-700 text-white" : i === idx ? "bg-teal-100 text-teal-900 ring-1 ring-teal-400" : "bg-stone-100 text-stone-500"}`}>
              {ICON[s]} {t(`pose.${s}`)}
            </li>
          ))}
        </ol>
      )}
      {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{err}</p>}
      {phase === "idle" && (
        <div className="flex flex-wrap gap-2">
          <button onClick={start} className="btn-primary flex-1 py-3">📷 {t("startCamera")}</button>
          <button onClick={onBack} className="btn">← {t("back")}</button>
        </div>
      )}
    </div>
  );
}
