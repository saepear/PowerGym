import { useState } from "react";
import {
  ShieldCheck,
  KeyRound,
  DatabaseBackup,
  ChevronRight,
  History,
  LockKeyhole,
  FileCheck2,
} from "lucide-react";
type Row = Record<string, any>;
type Show = (modal?: string, item?: Row) => void;
type Run = (op: string, data?: Row) => void;
export const securityTitles: Row = {
  account: "Seguridad de mi cuenta",
  new_code: "Generar código de recuperación",
  secret: "Código de recuperación",
  change_password: "Cambiar contraseña",
  reset_password: "Restablecer contraseña",
  permissions: "Permisos de la cuenta",
  journal: "Detalle de auditoría",
  restore: "Verificar y restaurar copia",
};
const permissions: Row = {
  member: "Editar miembros y carnés",
  subscribe: "Gestionar membresías y abonos",
  loyalty: "Canjear puntos y registrar referidos",
  access: "Registrar entradas y salidas",
  shift: "Abrir y cerrar caja",
  movement: "Registrar movimientos de caja",
  sale: "Cobrar ventas",
  refund: "Devolver productos",
  stock: "Ajustar inventario y registrar compras",
  reserve: "Gestionar reservas",
  routine: "Asignar y versionar rutinas",
  class: "Programar y cancelar sesiones",
};
export const can = (user: Row, op: string) =>
  !user.denied?.includes(
    (
      {
        open: "shift",
        close: "shift",
        freeze: "subscribe",
        pay: "subscribe",
        cancel: "subscribe",
        card: "member",
        session: "class",
        cancel_event: "class",
      } as Row
    )[op] || op,
  );
export function PasswordForm({
  op,
  item,
  run,
  busy,
  close,
}: {
  op: string;
  item: Row;
  run: Run;
  busy: boolean;
  close: () => void;
}) {
  const recovery = op === "recover",
    code = op === "new_code";
  return (
    <form
      className="security-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(op, {
          id: item.id,
          ...Object.fromEntries(new FormData(e.currentTarget)),
        });
      }}
    >
      {recovery ? (
        <>
          <label>
            Usuario
            <input name="name" required autoComplete="username" />
          </label>
          <label>
            Código de recuperación
            <input
              name="token"
              required
              autoComplete="off"
              spellCheck={false}
              placeholder="Código de un solo uso"
            />
          </label>
        </>
      ) : (
        <>
          <p>
            {code
              ? "El nuevo código reemplazará al anterior. Guárdalo fuera del equipo."
              : op === "reset_password"
                ? "Se cambiará la contraseña de " +
                  item.name +
                  " y se invalidará su código de recuperación."
                : "Este cambio invalida tu código de recuperación anterior."}
          </p>
          <label>
            Tu contraseña actual
            <input
              type="password"
              autoComplete="current-password"
              name="current"
              required
            />
          </label>
        </>
      )}
      {!code && (
        <div className={"fields " + (recovery ? "single" : "")}>
          <label>
            Nueva contraseña
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              required
              minLength={10}
              placeholder="Mínimo 10 caracteres"
            />
          </label>
          <label>
            Repetir contraseña
            <input
              type="password"
              name="repeat"
              autoComplete="new-password"
              required
              minLength={10}
            />
          </label>
        </div>
      )}
      <div className="actions">
        <button type="button" className="btn" onClick={close}>
          {recovery ? "Volver" : "Cancelar"}
        </button>
        <button className="btn primary" disabled={busy}>
          {code
            ? "Generar código"
            : recovery
              ? "Recuperar acceso"
              : "Guardar contraseña"}
        </button>
      </div>
    </form>
  );
}
function value(x: any) {
  if (x == null || x === "") return "—";
  if (typeof x === "boolean") return x ? "Sí" : "No";
  if (Array.isArray(x))
    return x.map((v) => permissions[v] || v).join(", ") || "Ninguno";
  return String(x);
}
const more: Row = {
  denied: "Acciones restringidas",
  hash: "Contraseña",
  recovery: "Código de recuperación",
  disabled: "Deshabilitada",
  qr: "Carné QR",
  cancelled: "Cancelación",
  lots: "Lotes",
  sequence: "Secuencia de lotes",
  discount_kind: "Tipo de descuento",
  restock: "Reingreso",
  has_recovery: "Recuperación",
};
const kinds: Row = {
  member: "Miembro",
  payment: "Movimiento",
  shift: "Turno",
  access: "Acceso",
  user: "Cuenta",
  settings: "Configuración",
  plan: "Plan",
  sub: "Membresía",
  routine: "Rutina",
  progress: "Medición",
  product: "Producto",
  stock: "Inventario",
  session: "Sesión",
  class: "Clase",
  reserve: "Reserva",
  machine: "Equipo",
  service: "Mantenimiento",
  trainer: "Entrenador",
  supplier: "Proveedor",
  promo: "Promoción",
};
export function SecurityDialog({
  op,
  item,
  show,
  run,
  busy,
  labels,
}: {
  op: string;
  item: Row;
  show: Show;
  run: Run;
  busy: boolean;
  labels: Row;
}) {
  if (op === "account")
    return (
      <div className="account-options">
        <p>
          {item.name} · {item.role}
        </p>
        <button onClick={() => show("change_password")}>
          <LockKeyhole />
          <span>
            Cambiar contraseña
            <small>Confirma tu contraseña actual para cambiarla.</small>
          </span>
          <ChevronRight />
        </button>
        <button onClick={() => show("new_code")}>
          <KeyRound />
          <span>
            {item.has_recovery
              ? "Reemplazar código de recuperación"
              : "Generar código de recuperación"}
            <small>
              Permite recuperar el acceso sin conexión y se usa una sola vez.
            </small>
          </span>
          <ChevronRight />
        </button>
      </div>
    );
  if (op === "secret")
    return (
      <div className="security-form">
        <p>
          Guarda este código en un lugar privado. Solo se muestra ahora. Se
          invalida al usarlo, cambiar la contraseña o generar otro.
        </p>
        <code className="recovery-secret">{item.token}</code>
        <button className="btn primary" onClick={() => show()}>
          Ya lo guardé
        </button>
      </div>
    );
  if (op === "permissions") {
    const keys =
      item.role === "Recepción"
        ? [
            "member",
            "subscribe",
            "access",
            "shift",
            "movement",
            "sale",
            "refund",
            "stock",
            "loyalty",
            "reserve",
          ]
        : ["routine", "class", "reserve"];
    return (
      <form
        className="security-form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          run(op, { id: item.id, denied: keys.filter((k) => !data.has(k)) });
        }}
      >
        <p>
          <b>
            {item.name} · {item.role}
          </b>
          <br />
          Marca las acciones permitidas. Desmarcar una acción conserva la
          consulta de los datos de su rol.
        </p>
        <div className="permission-grid">
          {keys.map((k) => (
            <label key={k}>
              <input type="checkbox" name={k} defaultChecked={can(item, k)} />
              {permissions[k]}
            </label>
          ))}
        </div>
        {item.role === "Entrenador" && (
          <small>
            El permiso para consultar y registrar medidas se configura en el
            vínculo de entrenador.
          </small>
        )}
        <div className="actions">
          <button className="btn" type="button" onClick={() => show()}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy}>
            <ShieldCheck />
            Guardar permisos
          </button>
        </div>
      </form>
    );
  }
  if (op === "journal")
    return (
      <div className="security-form">
        <div>
          <b>{item.name}</b>
          <p>
            {item.actor} · {item.at} · #{item.id}
          </p>
        </div>
        {!item.changes?.length && (
          <small>Este evento no tiene una comparación de campos.</small>
        )}
        {item.changes?.map((change: Row) => (
          <section className="audit-section" key={change.id}>
            <h3>
              {kinds[change.kind] || change.kind} #{change.id}
            </h3>
            {change.fields.length > 0 ? (
              <>
                <div className="audit-row">
                  <small>Campo</small>
                  <small>Antes</small>
                  <small>Después</small>
                </div>
                {change.fields.map((x: Row) => (
                  <div className="audit-row" key={x.field}>
                    <span>{more[x.field] || labels[x.field] || x.field}</span>
                    <span>{value(x.before)}</span>
                    <b>{value(x.after)}</b>
                  </div>
                ))}
              </>
            ) : (
              <small>Sin valores públicos para comparar.</small>
            )}
          </section>
        ))}
      </div>
    );
  if (op === "restore")
    return (
      <form
        className="security-form"
        onSubmit={(e) => {
          e.preventDefault();
          run("restore", {
            file: item.file,
            ...Object.fromEntries(new FormData(e.currentTarget)),
          });
        }}
      >
        <b>
          <FileCheck2 /> Copia verificada · {item.file}
        </b>
        <div className="selection-summary">
          {[
            ["Miembros", item.members],
            ["Movimientos", item.payments],
            ["Archivos", item.media],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
        <p>
          Restaurar sustituye los datos operativos, incluidos caja y ventas. Se
          conservarán las cuentas y la auditoría actuales. Se guardará una copia
          previa y se cerrará la sesión.
        </p>
        <label>
          Contraseña de administrador
          <input
            type="password"
            autoComplete="current-password"
            required
            name="current"
          />
        </label>
        <label>
          Escribe RESTAURAR para confirmar
          <input
            name="confirmation"
            pattern="RESTAURAR"
            autoComplete="off"
            required
          />
        </label>
        <div className="actions">
          <button className="btn" type="button" onClick={() => show()}>
            Cancelar
          </button>
          <button className="btn danger" disabled={busy}>
            Restaurar copia
          </button>
        </div>
      </form>
    );
  return <PasswordForm {...{ op, item, run, busy }} close={() => show()} />;
}
export function Backups({
  info,
  run,
  busy,
}: {
  info?: Row;
  run: Run;
  busy: boolean;
}) {
  const [q, select] = useState("");
  const files: Row[] = info?.files || [],
    chosen = files.find((x) => x.file === q) || files[0];
  return (
    <section className="panel backup-panel">
      <div className="row">
        <h2>
          <DatabaseBackup />
          Copias de seguridad
        </h2>
        <button
          className="btn primary"
          disabled={!info || busy}
          onClick={() => run("backup")}
        >
          <DatabaseBackup />
          Crear copia local
        </button>
      </div>
      {!info ? (
        <p>Disponible en PowerGym de escritorio.</p>
      ) : (
        <>
          <p>
            Se conservan las últimas 14 copias diarias y todas las manuales y
            previas a una restauración. El cifrado requiere este perfil de
            Windows.
          </p>
          {info.warning && (
            <p className="error">Error de respaldo · {info.warning}</p>
          )}
          <small>{info.folder}</small>
          {chosen ? (
            <div className="row backup-select">
              <label>
                Copias disponibles · {files.length}
                <select
                  value={chosen.file}
                  onChange={(e) => select(e.target.value)}
                >
                  {files.map((f) => (
                    <option key={f.file} value={f.file}>
                      {f.file.slice(9, 19)} · {f.file.slice(20, 22)}:
                      {f.file.slice(22, 24)}:{f.file.slice(24, 26)} · {f.type} ·{" "}
                      {Math.ceil(f.size / 1024)} KB
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="btn"
                disabled={busy}
                onClick={() => run("verify", { file: chosen.file })}
              >
                <History />
                Verificar y revisar
              </button>
            </div>
          ) : (
            <p>Aún no hay copias protegidas.</p>
          )}
        </>
      )}
    </section>
  );
}
