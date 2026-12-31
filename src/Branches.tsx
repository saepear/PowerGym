import { useRef, useState } from "react";
import {
  Building2,
  Server,
  RefreshCw,
  X,
  Plus,
  ArrowRight,
} from "lucide-react";
import "./branches.css";
type Row = Record<string, any>;
const cop = (v: number) => "$" + v.toLocaleString("es-CO");
export function Branches({
  site,
  request,
  connected,
}: {
  site?: Row;
  request: (op: string, v: Row) => Promise<Row>;
  connected: (v: Row) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [url, U] = useState(localStorage.centralUrl || ""),
    [branch, B] = useState(localStorage.centralBranch || ""),
    [key, K] = useState(""),
    [mode, M] = useState("connect"),
    [error, E] = useState(""),
    [busy, W] = useState(false),
    [report, R] = useState<Row>(),
    [edit, D] = useState<Row>();
  function reset() {
    K("");
    E("");
    R(undefined);
    D(undefined);
    M("connect");
  }
  async function send(op: string, extra: Row = {}) {
    if (busy) return;
    W(true);
    E("");
    try {
      const a = await request(op, {
        url,
        branch,
        ...(op === "manage" ? { key, action: "list" } : {}),
        ...extra,
      });
      if (op === "manage") {
        R(a);
        D(undefined);
        return;
      }
      if (op === "connect") {
        localStorage.centralUrl = url;
        localStorage.centralBranch = extra.branch || branch;
        B(localStorage.centralBranch);
      }
      connected(a);
      ref.current?.close();
    } catch (e) {
      E(String(e));
    } finally {
      W(false);
    }
  }
  const rows: Row[] = report?.branches || [];
  const sum = (k: string) => rows.reduce((a, b) => a + b[k], 0);
  return (
    <>
      <button
        type="button"
        className="link-site"
        onClick={() => ref.current?.showModal()}
      >
        <Building2 size={16} />
        {site ? site.label + " · Cambiar sede" : "Conectar a una sucursal"}
        <ArrowRight size={14} />
      </button>
      <dialog
        ref={ref}
        className="sites"
        onClose={reset}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="site-title">
          <h2>
            <Building2 /> Sucursales
          </h2>
          <button
            aria-label="Cerrar"
            disabled={busy}
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </div>
        {report ? (
          <small>
            {url} · {report.month}
          </small>
        ) : (
          <div className="site-tabs">
            {["connect", "admin"].map((k, i) => (
              <button
                disabled={busy}
                className={mode === k ? "active" : ""}
                key={k}
                onClick={() => {
                  M(k);
                  E("");
                  K("");
                }}
              >
                {i ? "Administrar red" : "Trabajar en una sede"}
              </button>
            ))}
          </div>
        )}
        {!report ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(mode === "connect" ? "connect" : "manage");
            }}
          >
            <label>
              Dirección del servidor
              <input
                type="url"
                required
                placeholder="https://gym.ejemplo.com"
                value={url}
                onChange={(e) => U(e.target.value.trim())}
              />
            </label>
            {mode === "connect" ? (
              <label>
                Código de sucursal
                <input
                  value={branch}
                  required
                  maxLength={32}
                  pattern="[a-z0-9\-]+"
                  onChange={(e) => B(e.target.value.toLowerCase().trim())}
                  placeholder="centro"
                />
              </label>
            ) : (
              <label>
                Clave de administración central
                <input
                  type="password"
                  autoComplete="off"
                  required
                  value={key}
                  onChange={(e) => K(e.target.value)}
                />
              </label>
            )}
            <small>
              {mode === "connect"
                ? "Inicia sesión después con una cuenta de esa sede. Los datos locales permanecen separados."
                : "Usa la clave configurada en el servidor. No se guarda en este equipo."}
            </small>
            <button className="btn primary" disabled={busy}>
              <Server size={16} />
              {mode === "connect" ? "Conectar" : "Ver sucursales"}
            </button>
            {site && (
              <button
                type="button"
                disabled={busy}
                className="btn"
                onClick={() => send("local")}
              >
                Volver a los datos locales
              </button>
            )}
          </form>
        ) : edit ? (
          <form
            key={edit.branch || "create"}
            onSubmit={(e) => {
              e.preventDefault();
              const v = Object.fromEntries(new FormData(e.currentTarget));
              send("manage", {
                ...v,
                action: edit.branch ? "edit" : "create",
                branch: edit.branch || v.branch,
                revision: edit.revision,
                active: v.active === "on",
                capacity: Number(v.capacity),
              });
            }}
          >
            <h3>
              {edit.branch ? "Editar · " + edit.branch : "Nueva sucursal"}
            </h3>
            <label>
              Nombre
              <input
                name="label"
                defaultValue={edit.label}
                required
                maxLength={80}
              />
            </label>
            {edit.branch ? (
              <label>
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={edit.active}
                />{" "}
                Sede activa · Al pausar se cierran las sesiones.
              </label>
            ) : (
              <>
                <label>
                  Código único
                  <input
                    name="branch"
                    required
                    pattern="[a-z0-9\-]+"
                    maxLength={32}
                    placeholder="centro"
                  />
                </label>
                <label>
                  Aforo
                  <input
                    type="number"
                    name="capacity"
                    min="1"
                    max="100000"
                    required
                  />
                </label>
                <label>
                  Administrador de la sede
                  <input name="name" required autoComplete="off" />
                </label>
                <label>
                  Contraseña inicial
                  <input
                    type="password"
                    name="password"
                    required
                    minLength={10}
                    autoComplete="new-password"
                  />
                </label>
              </>
            )}
            <div className="site-title">
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => {
                  D(undefined);
                  E("");
                }}
              >
                Cancelar
              </button>
              <button className="btn primary" disabled={busy}>
                Guardar
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="site-totals">
              {[
                ["Sedes activas", rows.filter((x) => x.active).length],
                ["Miembros", sum("members")],
                ["Membresías", cop(sum("plans"))],
                ["Ventas", cop(sum("sales"))],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <small>
              Ingresos netos del mes y fichas registradas en todas las sedes,
              incluidas las pausadas.
            </small>
            <div className="site-title">
              <button
                className="btn"
                disabled={busy}
                onClick={() => send("manage")}
              >
                <RefreshCw size={15} />
                Actualizar
              </button>
              <button
                className="btn primary"
                disabled={busy}
                onClick={() => D({})}
              >
                <Plus size={15} />
                Nueva sede
              </button>
            </div>
            {rows.map((x) => (
              <div className="site-entry" key={x.branch}>
                <div>
                  <b>{x.label}</b> · {x.branch} {!x.active && "· Pausada"}
                  <small>
                    {x.members} miembros · {cop(x.plans)} en membresías ·{" "}
                    {cop(x.sales)} en ventas
                  </small>
                </div>
                <button className="btn" disabled={busy} onClick={() => D(x)}>
                  Editar
                </button>
                {x.active && (
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => send("connect", { branch: x.branch })}
                  >
                    Conectar
                  </button>
                )}
              </div>
            ))}
          </>
        )}
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
      </dialog>
    </>
  );
}
