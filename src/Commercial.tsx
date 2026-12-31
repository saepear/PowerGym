import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ShieldCheck,
  Download,
  Copy,
  RefreshCw,
  X,
  KeyRound,
  PackageCheck,
} from "lucide-react";
import "./commercial.css";
type Info = Record<string, any>;
export function Commercial({
  signedIn,
  admin,
}: {
  signedIn: boolean;
  admin: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [license, L] = useState<Info>({}),
    [update, U] = useState<Info>({}),
    [code, C] = useState(""),
    [error, E] = useState(""),
    [message, M] = useState(""),
    [checking, B] = useState(false),
    [working, W] = useState(false),
    [auto, A] = useState(localStorage.autoInstall === "yes"),
    [countdown, D] = useState(0);
  const untouched = useRef(true),
    busy = useRef(false),
    logged = useRef(signedIn);
  logged.current = signedIn;
  async function refresh() {
    try {
      L(await invoke<Info>("product", { op: "status", code: "" }));
    } catch (e) {
      E(String(e));
    }
  }
  async function check(start = false) {
    if (busy.current) return;
    busy.current = true;
    B(true);
    try {
      const info = await invoke<Info>("update", { op: "check" });
      U({ ...info, checked: true });
      if (
        start &&
        info.ready &&
        untouched.current &&
        !logged.current &&
        localStorage.autoInstall === "yes"
      )
        D(15);
    } catch (e) {
      U({ problem: String(e) });
    } finally {
      B(false);
      busy.current = false;
    }
  }
  function open() {
    D(0);
    untouched.current = false;
    C("");
    M("");
    E("");
    void refresh();
    dialog.current?.showModal();
  }
  useEffect(() => {
    let live = true;
    const touch = () => {
      untouched.current = false;
      D(0);
    };
    const initial = setTimeout(() => {
      if (live) {
        void refresh();
        void check(true);
      }
    }, 250);
    const polling = setInterval(() => check(), 12 * 3600000);
    const clock = setInterval(() => refresh(), 60000);
    window.addEventListener("product-panel", open);
    window.addEventListener("keydown", touch);
    window.addEventListener("pointerdown", touch);
    return () => {
      live = false;
      clearTimeout(initial);
      clearInterval(polling);
      clearInterval(clock);
      window.removeEventListener("product-panel", open);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("pointerdown", touch);
    };
  }, []);
  async function install() {
    if (logged.current || busy.current) return;
    D(0);
    W(true);
    E("");
    busy.current = true;
    try {
      await invoke("update", { op: "install" });
    } catch (e) {
      E(String(e));
      dialog.current?.showModal();
    } finally {
      W(false);
      busy.current = false;
    }
  }
  useEffect(() => {
    if (!countdown || signedIn) return;
    const t = setTimeout(() => {
      if (countdown === 1) {
        if (untouched.current) void install();
      } else D(countdown - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [countdown, signedIn]);
  async function activate() {
    W(true);
    E("");
    M("");
    try {
      L(await invoke<Info>("product", { op: "activate", code: code.trim() }));
      C("");
      M("Licencia activada en esta instalación.");
    } catch (e) {
      E(String(e));
    } finally {
      W(false);
    }
  }
  const canManage = !signedIn || admin;
  return (
    <>
      <button
        className={
          "product-link " + (license.active === false ? "expired" : "")
        }
        onClick={open}
        title="Licencia y actualizaciones"
      >
        {update.ready ? <Download size={13} /> : <ShieldCheck size={13} />}
        {update.ready
          ? "Actualización lista"
          : license.status === "Prueba"
            ? "Prueba · " + license.days + " días"
            : license.active
              ? "Versión " + license.version
              : license.status || "Licencia y versión"}
      </button>
      {!!countdown && !signedIn && (
        <div role="alert" className="update-countdown">
          Actualización en {countdown} s.{" "}
          <button className="btn" onClick={() => D(0)}>
            Posponer
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        className="product-panel"
        onCancel={(e) => {
          if (working) e.preventDefault();
        }}
        onClose={() => C("")}
      >
        <div className="row">
          <h2>
            <ShieldCheck /> Licencia y actualizaciones
          </h2>
          <button
            aria-label="Cerrar ventana"
            disabled={working}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        <section>
          <div className="row">
            <b>{license.customer || "PowerGym"}</b>
            <span className={"pill " + (license.active ? "" : "red")}>
              {license.status}
            </span>
          </div>
          <small>
            {license.expires
              ? "Vigencia hasta el " +
                license.expires.split("-").reverse().join("/")
              : license.active
                ? "Licencia permanente"
                : "Se requiere una licencia válida para registrar operaciones."}
          </small>
          {license.active === false && (
            <p>
              Sigues teniendo acceso a consultas, copias de seguridad y cierre
              de caja.
            </p>
          )}
          {canManage && license.device && (
            <>
              <label>Identificador de instalación</label>
              <div className="row">
                <code>{license.device}</code>
                <button
                  className="btn"
                  title="Copiar identificador"
                  onClick={() =>
                    navigator.clipboard.writeText(license.device).then(
                      () => M("Identificador copiado."),
                      () =>
                        E("Selecciona el identificador y cópialo manualmente."),
                    )
                  }
                >
                  <Copy size={15} /> Copiar
                </button>
              </div>
              <details open={!license.active || license.status === "Prueba"}>
                <summary>
                  {license.active && license.customer
                    ? "Renovar licencia"
                    : "Activar licencia"}
                </summary>
                <p>
                  Comparte el identificador con el proveedor de PowerGym y pega
                  aquí el código recibido. Puedes activarlo sin internet.
                </p>
                <textarea
                  aria-label="Código de activación"
                  value={code}
                  onChange={(e) => C(e.target.value)}
                  maxLength={4096}
                  rows={3}
                  spellCheck={false}
                  placeholder="Código de activación"
                />
                <button
                  disabled={working || !code.trim()}
                  className="btn primary"
                  onClick={activate}
                >
                  <KeyRound size={15} />
                  Activar en este equipo
                </button>
              </details>
            </>
          )}
          {message && <small role="status">{message}</small>}
        </section>
        <section>
          <div className="row">
            <b>PowerGym {license.version}</b>
            <button
              className="btn"
              disabled={checking || working}
              onClick={() => check()}
            >
              <RefreshCw size={15} />
              Buscar actualizaciones
            </button>
          </div>
          <small role="status">
            {checking
              ? "Buscando y verificando actualizaciones…"
              : update.problem ||
                (update.ready
                  ? "Versión " + update.version + " descargada y verificada."
                  : update.checked
                    ? "Tienes la última versión disponible."
                    : "Comprobación automática al iniciar.")}
          </small>
          {canManage && (
            <label className="auto-update">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => {
                  A(e.target.checked);
                  localStorage.autoInstall = e.target.checked ? "yes" : "no";
                }}
              />{" "}
              Instalar automáticamente al iniciar si no hay actividad durante 15
              segundos
            </label>
          )}
          {update.ready && (
            <>
              {update.notes && <p>{update.notes}</p>}
              {signedIn ? (
                <small>Cierra la sesión para instalar.</small>
              ) : (
                <>
                  <small>
                    Se creará una copia local antes de cerrar PowerGym. Cierra
                    la caja y detén la central de este perfil.
                  </small>
                  <button
                    className="btn primary"
                    disabled={checking || working}
                    onClick={install}
                  >
                    <PackageCheck size={16} />
                    Instalar y reiniciar
                  </button>
                </>
              )}
            </>
          )}
        </section>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </dialog>
    </>
  );
}
