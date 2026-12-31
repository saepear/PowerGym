import { useState } from "react";
import {
  MessageCircle,
  Clock,
  ChevronRight,
  Inbox,
  Users,
  Send,
  History,
  SlidersHorizontal,
} from "lucide-react";
import "./communications.css";
type Row = Record<string, any>;
type Show = (key: string, item: Row) => void;
type Run = (op: string, v: Row) => void;
const pending = (a: Row) =>
  ["Pendiente", "Preparado", "En proceso", "Error", "Por verificar"].includes(
    a.status,
  );
const variables: Record<string, string> = {
  renew: "plan fecha",
  expiry: "plan fecha",
  return: "plan fecha",
  balance: "plan saldo",
  booking: "clase fecha",
  cancel: "clase fecha",
  inactive: "dias",
};
const examples: Row = {
  nombre: "Andrea",
  plan: "Mensual",
  fecha: "15/01/2027",
  clase: "Funcional",
  dias: "14",
  saldo: "25000",
};
const digits = (m: Row) =>
  String(m.phone || "")
    .replace(/\D/g, "")
    .replace(/^(3\d{9})$/, "57$1");
export function Communications({
  info,
  list,
  show,
}: {
  info: Row;
  list: (k: string) => Row[];
  show: Show;
}) {
  const [tab, pick] = useState("Bandeja"),
    [q, query] = useState(""),
    [status, filter] = useState(""),
    [page, move] = useState(0);
  const messages = list("message"),
    contacts = new Map(list("contact").map((p) => [p.member, p]));
  const members: Row[] = list("member").map((m) => ({
    ...m,
    status:
      contacts.get(m.id)?.consent && contacts.get(m.id)?.phone === digits(m)
        ? "Autorizado"
        : "Sin autorización",
  }));
  const rules: Row[] = info.rules;
  const queue = messages.filter(pending);
  const data =
    tab === "Automatizaciones"
      ? rules
      : tab === "Contactos"
        ? members
        : tab === "Bandeja"
          ? queue
          : messages.filter((x) => !pending(x));
  const rows = data
    .filter(
      (x) =>
        (!status || status === (x.status || x.mode)) &&
        [x.name, x.phone, x.doc, x.subject, x.body]
          .join(" ")
          .toLocaleLowerCase()
          .includes(q.trim().toLocaleLowerCase()),
    )
    .sort((a, b) => String(b.updated || "").localeCompare(a.updated || ""));
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 12) - 1));
  return (
    <div className="comms stack">
      <section className="panel row">
        <div>
          <h2>
            <MessageCircle /> WhatsApp Business
          </h2>
          <small>
            {info.connected
              ? "Credenciales configuradas · Solo las reglas automáticas envían mensajes."
              : "Revisión manual · Configura las credenciales de Meta para activar envíos automáticos."}
          </small>
        </div>
        <b className="pill">
          {members.filter((x) => x.status === "Autorizado").length} con permiso
        </b>
      </section>
      <div className="profile-tabs">
        {["Bandeja", "Automatizaciones", "Contactos", "Historial"].map(
          (t, i) => {
            const Icon = [Inbox, SlidersHorizontal, Users, History][i];
            return (
              <button
                key={t}
                aria-pressed={tab === t}
                onClick={() => {
                  pick(t);
                  query("");
                  filter("");
                  move(0);
                }}
              >
                <Icon />
                {t}
                {i === 0 ? " · " + queue.length : ""}
              </button>
            );
          },
        )}
      </div>
      <div className="row">
        <input
          type="search"
          aria-label="Buscar en comunicaciones"
          value={q}
          placeholder={
            tab === "Contactos"
              ? "Buscar miembro, documento o teléfono"
              : "Buscar por nombre o contenido"
          }
          onChange={(e) => {
            query(e.target.value);
            move(0);
          }}
        />
        <select
          aria-label="Filtrar por estado"
          value={status}
          onChange={(e) => {
            filter(e.target.value);
            move(0);
          }}
        >
          <option value="">Todos los estados</option>
          {[...new Set(data.map((a) => a.status || a.mode))].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      {!rows.length && (
        <section className="panel empty-comms">
          <Inbox size={36} />
          <h2>
            {q || status
              ? "Sin coincidencias"
              : tab === "Bandeja"
                ? "Bandeja al día"
                : "Todavía no hay registros"}
          </h2>
          <p>
            {tab === "Bandeja"
              ? "Registra el consentimiento en Contactos. Los avisos que correspondan aparecerán aquí."
              : "Revisa los filtros o vuelve más tarde."}
          </p>
        </section>
      )}
      <div
        className={tab === "Automatizaciones" ? "rule-list" : "message-list"}
      >
        {rows.slice(current * 12, current * 12 + 12).map((x) =>
          tab === "Automatizaciones" ? (
            <button
              key={x.code}
              className="panel rule"
              onClick={() => show("comm_rule", x)}
            >
              <div className="row">
                <b>{x.name}</b>
                <ChevronRight />
              </div>
              <small>{x.body}</small>
              <div className="row">
                <span>
                  <Clock />
                  {x.start} – {x.stop}
                </span>
                <b className="pill">{x.mode}</b>
              </div>
            </button>
          ) : (
            <button
              key={x.id}
              className="panel row"
              onClick={() =>
                show(tab === "Contactos" ? "contact" : "message", x)
              }
            >
              <div>
                <b>{x.name}</b>
                <small>
                  {tab === "Contactos"
                    ? [x.doc, x.phone || "Sin teléfono"].join(" · ")
                    : x.subject + " · " + x.updated}
                </small>
              </div>
              <b className="pill">{x.status}</b>
              <ChevronRight />
            </button>
          ),
        )}
      </div>
      {rows.length > 12 && (
        <div className="row">
          <button
            className="btn"
            disabled={!current}
            onClick={() => move(current - 1)}
          >
            Anterior
          </button>
          {current + 1} / {Math.ceil(rows.length / 12)}
          <button
            className="btn"
            disabled={current * 12 + 12 >= rows.length}
            onClick={() => move(current + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
    </div>
  );
}

export function Contact({
  member: m,
  pref,
  run,
  busy,
}: {
  member: Row;
  pref?: Row;
  run: Run;
  busy: boolean;
}) {
  const [consent, allow] = useState(
    !!pref?.consent && digits(m) === pref.phone,
  );
  return (
    <form
      className="stack comm-form"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        run("contact", {
          member: m.id,
          consent,
          birth: data.get("birth"),
          offers: data.has("offers"),
        });
      }}
    >
      <h2>{m.name}</h2>
      <small>
        {m.phone
          ? "WhatsApp · +" + digits(m)
          : "Agrega el teléfono al perfil para activar los mensajes."}
      </small>
      <label>
        Fecha de nacimiento · opcional
        <input type="date" name="birth" defaultValue={pref?.birth} />
      </label>
      <label className="gate-check">
        <input
          name="consent"
          type="checkbox"
          checked={consent}
          disabled={!m.phone}
          onChange={(e) => allow(e.target.checked)}
        />
        El miembro autorizó avisos de servicio por WhatsApp
      </label>
      {consent && (
        <label className="gate-check">
          <input
            type="checkbox"
            name="offers"
            defaultChecked={pref?.phone === digits(m) && pref?.offers}
          />
          También autorizó cumpleaños, inactividad y campañas de retorno
        </label>
      )}
      <small>
        {pref && "Último cambio · " + pref.at + " · " + pref.actor + ". "}Al
        retirar el permiso se anulan los mensajes pendientes.
      </small>
      <button disabled={busy} className="btn primary">
        Guardar preferencias
      </button>
    </form>
  );
}

export function Rule({
  item,
  info,
  run,
  busy,
}: {
  item: Row;
  info: Row;
  run: Run;
  busy: boolean;
}) {
  const [a, set] = useState(item);
  const field = (k: string) => ({
    name: k,
    value: a[k],
    onChange: (e: any) => set({ ...a, [k]: e.target.value }),
  });
  return (
    <form
      className="stack comm-form"
      onSubmit={(e) => {
        e.preventDefault();
        run("comm_rule", { ...a, days: Number(a.days) });
      }}
    >
      <h2>{a.name}</h2>
      <div className="gate-fields">
        <label>
          Modo
          <select {...field("mode")}>
            <option>Revisión</option>
            <option>Pausada</option>
            <option disabled={!info.connected}>Automática</option>
          </select>
        </label>
        {item.days > 0 && (
          <label>
            {a.code === "renew"
              ? "Días antes de vencer"
              : a.code === "return"
                ? "Días después de vencer"
                : "Días sin asistir"}
            <input
              type="number"
              min={1}
              max={365}
              required
              {...field("days")}
            />
          </label>
        )}
        <label>
          Desde
          <input type="time" required {...field("start")} />
        </label>
        <label>
          Hasta
          <input type="time" required {...field("stop")} />
        </label>
      </div>
      <label>
        Plantilla
        <textarea required rows={3} maxLength={900} {...field("body")} />
      </label>
      <div className="comm-vars">
        {("nombre " + (variables[a.code] || ""))
          .trim()
          .split(" ")
          .map((k) => (
            <button
              type="button"
              className="btn"
              key={k}
              onClick={() => set({ ...a, body: a.body + " {" + k + "}" })}
            >
              {"{" + k + "}"}
            </button>
          ))}
      </div>
      <div className="panel">
        <small>Vista previa · Ejemplo</small>
        <p>
          {a.body.replace(
            /\{(\w+)\}/g,
            (_: string, k: string) => examples[k] || "?",
          )}
        </p>
      </div>
      {a.mode === "Automática" ? (
        <>
          <div className="gate-fields">
            <label>
              Plantilla aprobada en Meta
              <input required {...field("template")} />
            </label>
            <label>
              Idioma aprobado
              <input required {...field("language")} />
            </label>
          </div>
          <small>
            Meta usará el texto aprobado con las variables en el orden indicado.
            Se procesarán también los pendientes.
          </small>
          <label className="gate-check">
            <input type="checkbox" required />
            Confirmo que coinciden las plantillas y autorizo los envíos
            automáticos
          </label>
        </>
      ) : (
        <small>
          El horario corresponde al envío automático. En revisión, el envío se
          confirma en WhatsApp.
        </small>
      )}
      <button disabled={busy} className="btn primary">
        Guardar automatización
      </button>
    </form>
  );
}

export function Message({
  item: a,
  run,
  busy,
}: {
  item: Row;
  run: Run;
  busy: boolean;
}) {
  const action = (status: string, label: string) => (
    <button
      disabled={busy}
      className="btn"
      onClick={() => run("message", { id: a.id, status })}
    >
      {label}
    </button>
  );
  return (
    <div className="stack comm-form">
      <div className="row">
        <h2>{a.name}</h2>
        <b className="pill">{a.status}</b>
      </div>
      <small>
        +{a.phone} · {a.subject} · {a.mode}
      </small>
      <p className="panel">{a.body}</p>
      <small>
        Creado · {a.at}
        <br />
        Último cambio · {a.updated} {a.actor} {a.detail}
      </small>
      {a.status === "Pendiente" && (
        <button
          className="btn primary"
          disabled={busy}
          onClick={() => run("message", { id: a.id, status: "Preparado" })}
        >
          <Send /> Preparar en WhatsApp
        </button>
      )}
      {a.status === "Preparado" && (
        <>
          <small>
            Confirma el envío en el chat antes de marcarlo. También puedes
            copiar el texto del mensaje.
          </small>
          {action("Enviado manualmente", "Ya lo envié")}
        </>
      )}
      {["Error", "Por verificar", "En proceso"].includes(a.status) && (
        <>
          <small>
            Comprueba en Meta que no se haya enviado antes de reintentar.
          </small>
          {action("Pendiente", "Volver a la cola")}
        </>
      )}
      {pending(a) &&
        a.status !== "En proceso" &&
        action("Omitido", "Omitir mensaje")}
    </div>
  );
}
