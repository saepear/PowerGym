import { MemberQr } from "./member-qr";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Printer, QrCode, RefreshCw, Ban } from "lucide-react";

type Member = {
  id: number;
  name: string;
  qr?: string;
  phone?: string;
  status: string;
  plan?: string;
  end?: string;
};
export function AccessCard({
  member,
  busy,
  onBack,
  onChange,
}: {
  member: Member;
  busy: boolean;
  onBack: () => void;
  onChange: (operation: string) => void;
}) {
  const [confirm, setConfirm] = useState("");
  const revoke = confirm === "revoke_qr";
  return (
    <div className="credential">
      <article className="pass">
        <div className="row">
          <b>PowerGym</b>
          <span>#{member.id}</span>
        </div>
        {member.qr ? (
          <QRCodeSVG
            value={member.qr}
            size={208}
            level="M"
            marginSize={4}
            title="Código de acceso personal"
          />
        ) : (
          <div className="pass-placeholder">
            <QrCode size={76} />
          </div>
        )}
        <h2>{member.name}</h2>
        <small>Acceso personal</small>
      </article>
      <div className="pass-actions">
        <b>
          {member.plan && member.plan + " · "}
          {member.status}
        </b>
        <p>
          {member.qr
            ? "Escanea el carné en recepción o en el quiosco. PowerGym verifica la membresía en cada entrada."
            : "Crea un código individual sin incluir el documento, el teléfono ni el correo del miembro."}
        </p>
        {confirm ? (
          <div role="alert">
            <p>
              El QR actual dejará de funcionar de inmediato.{" "}
              {revoke
                ? "El documento y la tarjeta seguirán disponibles."
                : "Entrega el nuevo carné al miembro."}
            </p>
            <button
              className="btn"
              disabled={busy}
              onClick={() => setConfirm("")}
            >
              Volver
            </button>
            <button
              className="btn danger"
              disabled={busy}
              onClick={() => onChange(confirm)}
            >
              {revoke ? "Confirmar revocación" : "Confirmar reemplazo"}
            </button>
          </div>
        ) : member.qr ? (
          <>
            <button className="btn primary" onClick={() => window.print()}>
              <Printer /> Imprimir carné
            </button>
            <MemberQr
              token={member.qr}
              phone={member.phone || ""}
              id={member.id}
            />
            <button className="btn" onClick={() => setConfirm("issue_qr")}>
              <RefreshCw /> Reemplazar QR
            </button>
            <button
              className="btn error"
              onClick={() => setConfirm("revoke_qr")}
            >
              <Ban /> Revocar QR
            </button>
          </>
        ) : (
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => onChange("issue_qr")}
          >
            <QrCode /> Generar QR
          </button>
        )}
        <button className="text" onClick={onBack}>
          <ArrowLeft /> Volver al perfil
        </button>
      </div>
    </div>
  );
}
