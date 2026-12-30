import { useEffect, useRef, useState } from "react";
import * as QRCode from "qrcode";
import { invoke, isTauri } from "@tauri-apps/api/core";
import * as I from "lucide-react";

const native = isTauri();

function phoneDigits(phone: string) {
  let d = phone.replace(/\D/g, "");
  if (d.length === 10 && d.startsWith("3")) d = "57" + d;
  return d.length >= 7 ? d : "";
}

function legacyCopy(src: string) {
  return new Promise<boolean>((resolve) => {
    const box = document.createElement("div");
    box.contentEditable = "true";
    box.style.cssText = "position:fixed;left:-9999px;top:0";
    const img = document.createElement("img");
    img.onload = () => {
      box.appendChild(img);
      document.body.appendChild(box);
      const range = document.createRange();
      range.selectNode(img);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {}
      selection?.removeAllRanges();
      box.remove();
      resolve(ok);
    };
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

async function copyImage(src: string) {
  try {
    const blob = await (await fetch(src)).blob();
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": blob }),
    ]);
    return true;
  } catch {
    return legacyCopy(src);
  }
}

export function MemberQr({
  doc,
  name,
  phone,
  gym,
  auto,
}: {
  doc: string;
  name: string;
  phone: string;
  gym: string;
  auto?: boolean;
}) {
  const [png, setPng] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const sent = useRef(false);
  const digits = phoneDigits(phone);

  useEffect(() => {
    let live = true;
    setPng("");
    setNote("");
    sent.current = false;
    QRCode.toDataURL(doc, {
      width: 480,
      margin: 4,
      errorCorrectionLevel: "M",
    })
      .then((url) => live && setPng(url))
      .catch(() => live && setNote("No se pudo generar el código QR."));
    return () => {
      live = false;
    };
  }, [doc]);

  async function send(automatic: boolean) {
    if (!png || !digits || busy) return;
    setBusy(true);
    setNote("");
    try {
      const copied = await copyImage(png);
      if (!copied && automatic) {
        setNote(
          "Pulsa «Enviar por WhatsApp» para copiar el QR y abrir el chat.",
        );
        return;
      }
      const message =
        "Hola " +
        name +
        ", este es tu código QR de ingreso a " +
        gym +
        ". Muéstralo en recepción para registrar tu entrada y salida. Documento: " +
        doc +
        ".";
      const url =
        "https://wa.me/" + digits + "?text=" + encodeURIComponent(message);
      if (native) await invoke("open_url", { url });
      else window.open(url, "_blank", "noopener");
      setNote(
        copied
          ? "QR copiado al portapapeles. En el chat de WhatsApp pega con Ctrl+V y envía."
          : "Chat abierto. Descarga el QR y adjúntalo al chat.",
      );
    } catch (e) {
      setNote(String(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (auto && png && digits && !sent.current) {
      sent.current = true;
      send(true);
    }
  }, [auto, png, digits]);

  function download() {
    const a = document.createElement("a");
    a.href = png;
    a.download = "QR-" + doc.replace(/[^\w.-]/g, "_") + ".png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return (
    <div className="qr-card">
      <div className="qr-box">
        {png ? <img src={png} alt={"Código QR de " + name} /> : <I.QrCode />}
      </div>
      <div className="qr-info">
        <b>Código QR de ingreso</b>
        <small>
          Se genera con el documento {doc}. El cliente lo muestra en recepción
          para registrar entrada y salida.
        </small>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            className="btn primary"
            disabled={busy || !png || !digits}
            onClick={() => send(false)}
          >
            <I.MessageCircle /> Enviar por WhatsApp
          </button>
          <button type="button" className="btn" disabled={!png} onClick={download}>
            <I.Download /> Descargar QR
          </button>
        </div>
        {!digits && (
          <small className="error">
            Agrega el teléfono del miembro con «Editar» para enviarlo por
            WhatsApp.
          </small>
        )}
        {note && <small className="qr-note">{note}</small>}
      </div>
    </div>
  );
}
