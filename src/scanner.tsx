import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import * as I from "lucide-react";

function cameraError(e: unknown) {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Permiso de cámara denegado. Actívalo en Configuración de Windows › Privacidad y seguridad › Cámara, incluido el acceso para aplicaciones de escritorio.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No se encontró ninguna cámara conectada a este equipo.";
  if (name === "NotReadableError" || name === "AbortError")
    return "La cámara está en uso por otra aplicación o no se pudo iniciar.";
  return (
    "No se pudo abrir la cámara" +
    (e instanceof Error && e.message ? ": " + e.message : ".")
  );
}

export function QrScanner({
  paused,
  onCode,
}: {
  paused: boolean;
  onCode: (code: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const live = useRef({ paused, onCode });
  live.current = { paused, onCode };
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const el = video.current;
    const media = navigator.mediaDevices;
    if (!el || !media?.getUserMedia) {
      setError("Este equipo no permite usar la cámara desde la aplicación.");
      return;
    }
    const ctx = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    });
    if (!ctx) {
      setError("No se pudo preparar el lector de códigos.");
      return;
    }
    const canvas = ctx.canvas;
    let stream: MediaStream | undefined;
    let frame = 0;
    let last = 0;
    let lastCode = "";
    let lastAt = 0;
    let stopped = false;
    setError("");
    setReady(false);

    media
      .getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })
      .then(async (s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        el.srcObject = s;
        try {
          await el.play();
        } catch {}
        if (stopped) return;
        setReady(true);
        const tick = (now: number) => {
          if (stopped) return;
          frame = requestAnimationFrame(tick);
          if (live.current.paused || now - last < 120) return;
          if (el.readyState < 2 || !el.videoWidth) return;
          last = now;
          const scale = Math.min(
            1,
            800 / Math.max(el.videoWidth, el.videoHeight),
          );
          const w = Math.round(el.videoWidth * scale);
          const h = Math.round(el.videoHeight * scale);
          if (canvas.width !== w) canvas.width = w;
          if (canvas.height !== h) canvas.height = h;
          ctx.drawImage(el, 0, 0, w, h);
          const qr = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, {
            inversionAttempts: "attemptBoth",
          });
          const code = qr?.data.trim();
          if (!code || !/^PG[A-F0-9]{32}$/.test(code)) return;
          if (code === lastCode && now - lastAt < 8000) {
            lastAt = now;
            return;
          }
          lastCode = code;
          lastAt = now;
          live.current.onCode(code);
        };
        frame = requestAnimationFrame(tick);
      })
      .catch((e) => {
        if (!stopped) setError(cameraError(e));
      });

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
    };
  }, [attempt]);

  return (
    <div className="viewfinder">
      <video ref={video} muted playsInline />
      {error ? (
        <div className="camera-error">
          <I.CameraOff />
          <p>{error}</p>
          <button
            type="button"
            className="btn"
            onClick={() => setAttempt((n) => n + 1)}
          >
            <I.RotateCcw /> Reintentar
          </button>
        </div>
      ) : (
        <>
          <span className="frame" />
          <span className="status">
            <I.QrCode /> {ready ? "Buscando código QR…" : "Encendiendo cámara…"}
          </span>
        </>
      )}
    </div>
  );
}
