import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import * as I from "lucide-react";

const native = isTauri();

function phoneDigits(phone: string) {
  let d = phone.replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("3")) d = "57" + d;
  return d.length >= 7 && d.length <= 15 ? d : "";
}

export function MemberQr({
  token,
  phone,
  id,
}: {
  token: string;
  phone: string;
  id: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const digits = phoneDigits(phone);
  async function share() {
    if (!digits || !canvas.current || busy) return;
    setBusy(true);
    let copied = false;
    try {
      const image = await new Promise<Blob | null>((resolve) =>
        canvas.current!.toBlob(resolve, "image/png"),
      );
      if (image) {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": image }),
        ]);
        copied = true;
      }
    } catch {}
    try {
      if (native) {
        await invoke("open_chat", {
          member: id,
          token,
          png: canvas.current.toDataURL("image/png").split(",")[1],
        });
        setNote(
          "Revisa el destinatario y la imagen en WhatsApp Web. Si no aparece el adjunto, " +
            (copied ? "pega con Ctrl+V." : "descarga el QR y adjúntalo."),
        );
        return;
      } else
        window.open("https://wa.me/" + digits, "_blank", "noopener,noreferrer");
      setNote(
        copied
          ? "QR copiado. Pégalo con Ctrl+V en el chat y confirma el envío."
          : "Descarga el QR y adjúntalo al chat.",
      );
    } catch (e) {
      setNote(
        typeof e === "string"
          ? e
          : "No se pudo abrir el chat. Descarga el QR y compártelo manualmente.",
      );
    } finally {
      setBusy(false);
    }
  }
  function download() {
    if (!canvas.current) return;
    const a = document.createElement("a");
    a.href = canvas.current.toDataURL("image/png");
    a.download = "PowerGym-" + id + ".png";
    a.click();
  }
  return (
    <>
      <QRCodeCanvas
        ref={canvas}
        value={token}
        level="M"
        size={480}
        marginSize={4}
        hidden
      />
      <button className="btn" onClick={download}>
        <I.Download />
        Descargar QR
      </button>
      <button className="btn" disabled={!digits || busy} onClick={share}>
        <I.MessageCircle />
        Abrir WhatsApp
      </button>
      <small role="status">
        {note ||
          (digits
            ? "WhatsApp Web · +" + digits + ". Confirma el envío en el chat."
            : "Agrega un teléfono válido al perfil para compartir el carné.")}
      </small>
    </>
  );
}
