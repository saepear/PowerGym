import { useEffect, useRef, useState } from "react";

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

type Row = Record<string, any>;
export function useReader(
  uid: number,
  cfg: Row,
  visible: boolean,
  onCode: (code: string) => void,
  waiting = false,
) {
  const [manual, change] = useState<boolean | null>(null);
  const [error, fail] = useState("");
  const [stream, send] = useState<MediaStream | null>(null);
  const [attempt, retry] = useState(0);
  const suspended = useRef(waiting);
  suspended.current = waiting;
  const live = useRef(onCode);
  live.current = onCode;
  useEffect(() => {
    change(null);
  }, [uid, cfg.start]);
  const active = !!uid && (manual ?? cfg.start) && (visible || cfg.background);
  const restart = () => retry((i) => i + 1);
  useEffect(() => {
    fail("");
    send(null);
    if (!active) return;
    const media = navigator.mediaDevices;
    if (!media?.getUserMedia) {
      fail("Cámara no disponible en este equipo.");
      return;
    }
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    const ctx = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      fail("No se pudo iniciar el lector.");
      return;
    }
    let stopped = false,
      lost = false,
      videoStream: MediaStream | undefined,
      tickId = 0,
      retryId = 0;
    function stop() {
      clearTimeout(tickId);
      if (videoStream)
        for (const track of videoStream.getTracks()) {
          track.onended = null;
          track.stop();
        }
      video.srcObject = null;
    }
    function disconnect(e: any) {
      if (stopped || lost) return;
      lost = true;
      stop();
      send(null);
      const again =
        cfg.retry && !["NotAllowedError", "SecurityError"].includes(e?.name);
      fail(cameraError(e) + (again ? " Reconectando…" : ""));
      if (again) retryId = window.setTimeout(restart, 5000);
    }
    async function start() {
      const { default: decode } = await import("jsqr");
      if (stopped) return;
      const feed = await media.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          ...(cfg.device
            ? { deviceId: { exact: cfg.device } }
            : { facingMode: { ideal: "environment" } }),
        },
      });
      videoStream = feed;
      if (stopped) {
        stop();
        return;
      }
      const track = feed.getVideoTracks()[0];
      track.onended = () => disconnect({ name: "NotFoundError" });
      video.srcObject = feed;
      await video.play();
      if (stopped || lost) return;
      send(feed);
      // Re-arm only after the code disappears for several consecutive samples.
      const held = new Set<string>();
      let empty = 0;
      const tick = () => {
        if (stopped || lost) return;
        if (track.readyState === "ended")
          return disconnect({ name: "NotFoundError" });
        tickId = window.setTimeout(tick, 150);
        if (video.readyState < 2 || !video.videoWidth) return;
        try {
          const scale = Math.min(
            1,
            720 / Math.max(video.videoWidth, video.videoHeight),
          );
          const w = Math.round(video.videoWidth * scale),
            h = Math.round(video.videoHeight * scale);
          const canvas = ctx!.canvas;
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          ctx!.clearRect(0, 0, w, h);
          ctx!.drawImage(video, 0, 0, w, h);
          const code = decode(ctx!.getImageData(0, 0, w, h).data, w, h, {
            inversionAttempts: "attemptBoth",
          })?.data.trim();
          if (!code || !/^PG[A-F0-9]{32}$/.test(code)) {
            if (++empty >= 4) held.clear();
            return;
          }
          empty = 0;
          if (held.has(code) || suspended.current) return;
          held.clear();
          held.add(code);
          live.current(code);
        } catch (e) {
          disconnect(e);
        }
      };
      tick();
    }
    start().catch(disconnect);
    return () => {
      stopped = true;
      clearTimeout(retryId);
      stop();
    };
  }, [active, uid, cfg.device, cfg.retry, attempt]);
  const status = !active
    ? manual === false
      ? "Pausado"
      : "Desactivado"
    : error
      ? "Sin cámara"
      : stream
        ? "Activo"
        : "Conectando";
  return {
    active,
    status,
    error,
    stream,
    restart,
    toggle: () => change(!active),
  };
}
export type Reader = ReturnType<typeof useReader>;
export function Preview({ reader }: { reader: Reader }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = reader.stream;
  }, [reader.stream]);
  return (
    <div className="viewfinder">
      <video ref={ref} muted playsInline autoPlay />
      {reader.stream ? (
        <>
          <span className="frame" />
          <span className="status">
            <I.QrCode />
            Acerca tu código QR
          </span>
        </>
      ) : (
        <div className="camera-error">
          {reader.active && !reader.error ? <I.ScanLine /> : <I.CameraOff />}
          <p>{reader.error || "Lector " + reader.status.toLowerCase()}</p>
          {reader.error && (
            <button className="btn" onClick={reader.restart}>
              <I.RotateCcw /> Reintentar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
