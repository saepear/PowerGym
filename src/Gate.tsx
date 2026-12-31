import { useEffect, useState, useRef } from "react";
import * as I from "lucide-react";
import { Preview, type Reader } from "./scanner";

type Row = Record<string, any>;
type Run = (op: string, v: Row) => void;

export function GateQuestion({
  prompt,
  answer,
}: {
  prompt: Row;
  answer: (choice?: string) => void;
}) {
  const [seconds, setSeconds] = useState(10);
  const finish = useRef(answer);
  finish.current = answer;
  useEffect(() => {
    const update = () => {
      const left = Math.ceil((prompt.deadline - performance.now()) / 1000);
      if (left <= 0) finish.current();
      else setSeconds(left);
    };
    update();
    const tick = window.setInterval(update, 100);
    return () => window.clearInterval(tick);
  }, [prompt]);
  const date = new Date(prompt.since.replace(" ", "T"));
  return (
    <section
      className="gate-question"
      role="region"
      aria-label="Confirmar acceso"
    >
      <div className="row">
        <b>Hola, {prompt.name}</b>
        <button
          type="button"
          className="text"
          aria-label="Cancelar registro"
          onClick={() => answer()}
        >
          <I.X />
        </button>
      </div>
      <h2>¿Qué deseas registrar?</h2>
      <p>
        Entrada anterior ·{" "}
        {date.toLocaleString("es-CO", {
          day: "numeric",
          month: "short",
          hour: "numeric",
          minute: "2-digit",
        })}{" "}
        · Hace {Math.floor(prompt.minutes / 60)} h {prompt.minutes % 60} min
      </p>
      <div className="gate-options">
        <button type="button" onClick={() => answer("Entrada")}>
          <I.LogIn />
          <strong>Entrada</strong>
          <small>Volví y olvidé marcar la salida</small>
        </button>
        <button type="button" onClick={() => answer("Salida")}>
          <I.LogOut />
          <strong>Salida</strong>
          <small>Terminé mi entrenamiento</small>
        </button>
      </div>
      <small>Se cancela en {seconds} s sin registrar cambios.</small>
      <progress value={seconds} max={10} />
    </section>
  );
}

export function feedback(a: Row, c: Row) {
  const ignored = a.status === "Ignorado",
    denied = a.status === "Denegado",
    exit = a.status === "Salida";
  if (!ignored && c.sounds && c.volume > 0) {
    try {
      const ctx = new AudioContext();
      const notes = denied
        ? [196, 196]
        : exit
          ? [820, 550]
          : a.warning
            ? [660]
            : [550, 820];
      notes.forEach((freq, i) => {
        const tone = ctx.createOscillator(),
          gain = ctx.createGain(),
          at = ctx.currentTime + i * 0.15;
        tone.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, at);
        gain.gain.exponentialRampToValueAtTime(c.volume * 0.001, at + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.19);
        tone.connect(gain).connect(ctx.destination);
        tone.start(at);
        tone.stop(at + 0.2);
      });
      setTimeout(() => void ctx.close(), 1100);
    } catch {}
  }
  return ignored ? 1000 : denied ? 5000 : a.warning ? 4000 : 3000;
}

export function GateResult({
  event: a,
  cfg,
  profile,
}: {
  event?: Row;
  cfg: Row;
  profile?: (id: number) => void;
}) {
  const denied = a?.status === "Denegado",
    exit = a?.status === "Salida",
    skip = a?.status === "Ignorado";
  const Icon = !a
    ? I.ScanLine
    : skip
      ? I.CopyCheck
      : denied
        ? I.CircleX
        : exit
          ? I.LogOut
          : a.warning
            ? I.CalendarClock
            : I.Check;
  const tone = !a
    ? "idle"
    : skip
      ? "skip"
      : denied
        ? "red"
        : exit
          ? "blue"
          : a.warning
            ? "amber"
            : "green";
  return (
    <div className={"gate-result " + tone} role="status">
      <div className="gate-symbol">
        {a?.photo && cfg.photo ? (
          <img src={a.photo} alt="" />
        ) : (
          <Icon size={32} />
        )}
      </div>
      <strong>
        {!a
          ? "Listo para registrar"
          : skip
            ? "Lectura repetida"
            : denied
              ? "Acceso denegado"
              : exit
                ? "Salida registrada"
                : "Entrada registrada"}
      </strong>
      {!a ? (
        <p>
          {cfg.mode === "Automático"
            ? "La entrada o salida se determina con el último registro del miembro."
            : cfg.mode}
        </p>
      ) : (
        <>
          <b>
            {!denied && !skip && (exit ? "Hasta pronto, " : "Bienvenido, ")}
            {a.name}
          </b>
          {a.forgotten && (
            <small>Visita anterior cerrada por salida olvidada</small>
          )}
          <p>
            {exit && a.minutes != null
              ? "Tiempo en el gimnasio · " +
                Math.floor(a.minutes / 60) +
                " h " +
                (a.minutes % 60) +
                " min"
              : a.plan
                ? a.plan +
                  (cfg.days
                    ? " · " +
                      (a.remaining === 0
                        ? "Vence hoy"
                        : a.remaining === 1
                          ? "Vence mañana"
                          : a.remaining + " días restantes")
                    : "")
                : a.reason}
          </p>
          {denied && profile && a.member > 0 && (
            <button className="text" onClick={() => profile(a.member)}>
              Ver perfil <I.ArrowUpRight />
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function ReaderBadge({
  reader: r,
  open,
}: {
  reader: Reader;
  open: () => void;
}) {
  return (
    <button
      className={"reader-badge " + (r.error ? "bad" : r.stream ? "ok" : "")}
      onClick={open}
      title="Gestionar lector"
    >
      <i /> Lector · {r.status}
    </button>
  );
}
export function ReaderControls({
  reader: r,
  settings,
}: {
  reader: Reader;
  settings?: () => void;
}) {
  return (
    <div className="gate-actions">
      <button className="btn" onClick={r.toggle}>
        {r.active ? (
          <>
            <I.Pause />
            Pausar cámara
          </>
        ) : (
          <>
            <I.Play />
            Activar cámara
          </>
        )}
      </button>
      {settings && (
        <button className="btn" onClick={settings}>
          <I.Settings /> Configurar
        </button>
      )}
    </div>
  );
}

function Clock() {
  const [time, set] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => set(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return <time>{time.toLocaleTimeString("es-CO", { hour12: false })}</time>;
}

export function Station({
  question,
  cfg,
  reader,
  kiosk,
  event,
  run,
  show,
  admin,
  modal,
  profile,
  count,
  capacity,
  records,
  today,
}: {
  cfg: Row;
  question: React.ReactNode;
  reader: Reader;
  kiosk: boolean;
  event?: Row;
  run: Run;
  show: (key: string) => void;
  admin: boolean;
  modal: string;
  profile: (id: number) => void;
  count: number;
  capacity: number;
  records: Row[];
  today: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!modal && !question) input.current?.focus({ preventScroll: true });
  }, [modal, !!question]);
  const daily = records.filter((a) => a.at.startsWith(today));
  const stats = [
    ["Dentro ahora", count + " / " + capacity, I.Users],
    [
      "Entradas hoy",
      daily.filter((a) => a.status === "Entrada").length,
      I.LogIn,
    ],
    [
      "Salidas hoy",
      daily.filter((a) => a.status === "Salida").length,
      I.LogOut,
    ],
    [
      "Denegados hoy",
      daily.filter((a) => a.status === "Denegado").length,
      I.ShieldAlert,
    ],
  ] as const;
  return (
    <div className="station">
      {kiosk ? (
        <div className="row kiosk-head">
          <div className="brand">
            <img src="/power.svg" />
            Power<span>Gym</span>
          </div>
          <Clock />
          <button className="btn" onClick={() => show("unlock")}>
            <I.LockKeyhole /> Salir del quiosco
          </button>
        </div>
      ) : (
        <div className="gate-stats">
          {stats.map(([caption, value, Icon]) => (
            <div key={caption}>
              <Icon />
              <div>
                <small>{caption}</small>
                <b>{value}</b>
              </div>
            </div>
          ))}
        </div>
      )}
      <section className="panel scan">
        <div className="row">
          <h2>
            <I.ScanLine />
            {kiosk ? "Autoservicio" : "Registro de acceso"}
            <span className="pill">{cfg.mode}</span>
          </h2>
          {kiosk ? (
            <small>{reader.status}</small>
          ) : (
            <ReaderControls
              reader={reader}
              settings={admin ? () => show("gate") : undefined}
            />
          )}
        </div>
        <div className="gate-pair">
          <Preview reader={reader} />
          {question || (
            <GateResult
              key={event?.status || "idle"}
              event={event}
              cfg={cfg}
              profile={kiosk ? undefined : profile}
            />
          )}
        </div>
        <form
          className="tools"
          inert={!!question}
          onSubmit={(e) => {
            e.preventDefault();
            const el = input.current!;
            const doc = el.value.trim();
            if (doc) run("access", { doc });
            el.value = "";
            el.focus({ preventScroll: true });
          }}
        >
          <input
            ref={input}
            required
            type={kiosk ? "password" : "text"}
            autoComplete="off"
            aria-label="Documento o código"
            placeholder="Documento o código del lector"
          />
          <button className="btn primary">
            Registrar <I.CornerDownLeft />
          </button>
          {!kiosk && (
            <button
              type="button"
              className="btn"
              onClick={() => show("correct")}
            >
              <I.ListRestart /> Corregir
            </button>
          )}
        </form>
      </section>
    </div>
  );
}

export function GateForm({
  cfg,
  run,
  busy,
  close,
}: {
  cfg: Row;
  run: Run;
  busy: boolean;
  close: () => void;
}) {
  const [c, set] = useState(cfg),
    [devices, update] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media?.enumerateDevices) return;
    const load = () =>
      media
        .enumerateDevices()
        .then((list) =>
          update(list.filter((x) => x.kind === "videoinput" && x.deviceId)),
        )
        .catch(() => {});
    load();
    media.addEventListener("devicechange", load);
    return () => media.removeEventListener("devicechange", load);
  }, []);
  function toggle(k: string, label: string) {
    return (
      <label className="gate-check">
        <input
          type="checkbox"
          checked={c[k]}
          onChange={(e) => set({ ...c, [k]: e.target.checked })}
        />
        {label}
      </label>
    );
  }
  function number(k: string, label: string, min: number, max: number) {
    return (
      <label>
        {label}
        <input
          type="number"
          name={k}
          required
          min={min}
          max={max}
          value={c[k]}
          onChange={(e) =>
            set({
              ...c,
              [k]: e.target.value === "" ? "" : Number(e.target.value),
            })
          }
        />
      </label>
    );
  }
  return (
    <form
      className="gate-form"
      onSubmit={(e) => {
        e.preventDefault();
        run("gate_settings", c);
      }}
    >
      <h2>
        <I.Camera /> Cámara y registro
      </h2>
      <div className="gate-fields">
        <label>
          Modo de registro
          <select
            name="mode"
            value={c.mode}
            onChange={(e) => set({ ...c, mode: e.target.value })}
          >
            {["Automático", "Solo entradas", "Solo salidas"].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label>
          Cámara
          <select
            value={c.device}
            onChange={(e) => set({ ...c, device: e.target.value })}
          >
            <option value="">Predeterminada del equipo</option>
            {c.device && !devices.some((x) => x.deviceId === c.device) && (
              <option value={c.device}>Cámara guardada · sin conexión</option>
            )}
            {devices.map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || "Cámara " + (i + 1)}
              </option>
            ))}
          </select>
        </label>
        {toggle("start", "Activar al iniciar sesión")}
        {toggle("background", "Leer desde otros módulos")}
        {toggle("retry", "Reconectar automáticamente")}
        {toggle("confirm", "Confirmar correcciones manuales")}
        {c.mode === "Automático" && (
          <>
            {number(
              "ask_minutes",
              "Pedir confirmación después de (minutos)",
              1,
              2880,
            )}
            <small>
              {c.cleanup && c.ask_minutes >= c.hours * 60
                ? "El cierre automático ocurrirá antes de la pregunta. Reduce el plazo para poder confirmar."
                : "A partir de " +
                  Math.floor(c.ask_minutes / 60) +
                  " h " +
                  (c.ask_minutes % 60) +
                  " min se preguntará si la persona entra o sale. Tiene 10 segundos para responder."}
            </small>
          </>
        )}
        {number("delay", "Bloquear repeticiones (segundos)", 1, 600)}
        <small>
          El bloqueo se aplica por persona. El resto de los miembros puede
          seguir entrando.
        </small>
      </div>
      <h2>
        <I.Bell /> Avisos de recepción
      </h2>
      <div className="gate-fields">
        {toggle("alerts", "Notificaciones flotantes")}
        {toggle("sounds", "Sonidos de registro")}
        {toggle("photo", "Mostrar foto en recepción")}
        {toggle("days", "Mostrar días restantes")}
        {number("warn", "Avisar antes del vencimiento (días)", 0, 365)}
        {number("volume", "Volumen (%)", 0, 100)}
      </div>
      <h2>
        <I.CalendarClock /> Visitas pendientes
      </h2>
      <div className="gate-fields">
        {toggle("cleanup", "Cerrar visitas automáticamente")}
        {c.cleanup && toggle("allDay", "Gimnasio abierto las 24 horas")}
        {c.cleanup && (
          <>
            {!c.allDay && (
              <>
                <label>
                  Hora de cierre
                  <input
                    type="time"
                    required
                    value={c.close}
                    onChange={(e) => set({ ...c, close: e.target.value })}
                  />
                </label>
                {number("grace", "Tolerancia (minutos)", 0, 360)}
              </>
            )}
            {number("hours", "Duración máxima (horas)", 1, 48)}
            <small>
              Se aplica el primer límite alcanzado. Las salidas automáticas se
              identifican en el historial.
            </small>
          </>
        )}
      </div>
      <div className="actions">
        <button type="button" className="btn" onClick={close}>
          Cancelar
        </button>
        <button className="btn primary" disabled={busy}>
          Guardar control de acceso
        </button>
      </div>
    </form>
  );
}
