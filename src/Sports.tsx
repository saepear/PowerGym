import { useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Dumbbell,
  Users,
  Printer,
  Copy,
  Activity,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
type Row = Record<string, any>;
type Show = (op?: string, item?: Row) => void;
const days = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];
const short = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const blank = (weekday: number) => ({
  weekday,
  exercise: "",
  sets: 3,
  reps: 10,
  rest: 60,
  load: "",
  note: "",
});
export function RoutineEditor({
  base,
  members,
  history,
  run,
  close,
  busy,
  error,
}: {
  base: Row;
  members: Row[];
  history: Row[];
  run: (op: string, item: Row) => void;
  close: () => void;
  busy: boolean;
  error: string;
}) {
  const [lines, setLines] = useState<Row[]>(base.exercises || [blank(0)]);
  const [day, setDay] = useState(lines[0].weekday);
  const [warning, warn] = useState("");
  const suggestions = Array.from(
    new Set(
      history.flatMap((x) => x.exercises?.map((l: Row) => l.exercise) || []),
    ),
  );
  const indexes = lines
    .map((l, i) => (l.weekday === day ? i : -1))
    .filter((i) => i >= 0);
  function patch(i: number, key: string, value: string) {
    setLines(lines.map((l, j) => (i === j ? { ...l, [key]: value } : l)));
    warn("");
  }
  function swap(a: number, b: number) {
    const next = lines.slice();
    [next[a], next[b]] = [next[b], next[a]];
    setLines(next);
  }
  return (
    <form
      className="flow routine-editor"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        const exercises = lines.map<Row>((x) => ({
          ...x,
          exercise: x.exercise.trim(),
          sets: Number(x.sets),
          reps: Number(x.reps),
          rest: x.rest === "" ? -1 : Number(x.rest),
          load: x.load === "" || x.load == null ? null : Number(x.load),
        }));
        const bad = exercises.find(
          (x) =>
            !x.exercise ||
            !Number.isInteger(x.sets) ||
            x.sets < 1 ||
            x.sets > 100 ||
            !Number.isInteger(x.reps) ||
            x.reps < 1 ||
            x.reps > 10000 ||
            !Number.isInteger(x.rest) ||
            x.rest < 0 ||
            x.rest > 3600 ||
            (x.load != null && (x.load < 0 || x.load > 2000)),
        );
        if (bad) {
          setDay(bad.weekday);
          warn(
            "Revisa los ejercicios del " +
              days[bad.weekday].toLowerCase() +
              ". Completa el nombre, las series, las repeticiones y el descanso.",
          );
          return;
        }
        run("routine", {
          member: Number(data.member),
          name: data.name,
          details: data.details,
          exercises,
        });
      }}
    >
      <div className="fields">
        <label>
          Alumno
          <select name="member" required defaultValue={base.member || ""}>
            <option value="">Seleccionar alumno</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · #{m.id}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nombre de la rutina
          <input
            name="name"
            required
            defaultValue={base.name}
            placeholder="Ej. Fuerza · Bloque 1"
          />
        </label>
      </div>
      <div className="sport-tabs">
        {days.map((d, i) => (
          <button
            type="button"
            key={d}
            aria-pressed={day === i}
            onClick={() => setDay(i)}
          >
            {d.slice(0, 3)}{" "}
            <span>{lines.filter((x) => x.weekday === i).length || "·"}</span>
          </button>
        ))}
      </div>
      <datalist id="exercise-names">
        {suggestions.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      {indexes.map((idx, pos) => {
        const line = lines[idx];
        return (
          <div className="exercise" key={idx}>
            <label>
              Ejercicio {pos + 1}
              <input
                list="exercise-names"
                aria-label={"Ejercicio " + (pos + 1)}
                placeholder="Nombre del ejercicio"
                value={line.exercise}
                onChange={(e) => patch(idx, "exercise", e.target.value)}
              />
            </label>
            {[
              ["sets", "Series", 1, 100],
              ["reps", "Reps.", 1, 10000],
              ["rest", "Pausa (s)", 0, 3600],
              ["load", "Carga (kg)", 0, 2000],
            ].map(([k, title, min, max]) => (
              <label key={k}>
                {title}
                <input
                  type="number"
                  min={min}
                  max={max}
                  step={k === "load" ? "any" : 1}
                  placeholder="—"
                  value={line[k] ?? ""}
                  onChange={(e) => patch(idx, String(k), e.target.value)}
                />
              </label>
            ))}
            <input
              aria-label={"Instrucciones " + (pos + 1)}
              placeholder="Indicaciones opcionales"
              value={line.note}
              onChange={(e) => patch(idx, "note", e.target.value)}
            />
            <div className="flex gap-3">
              <button
                type="button"
                title="Subir"
                disabled={!pos}
                onClick={() => swap(idx, indexes[pos - 1])}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                title="Bajar"
                disabled={pos === indexes.length - 1}
                onClick={() => swap(idx, indexes[pos + 1])}
              >
                <ArrowDown />
              </button>
              <button
                title="Quitar ejercicio"
                type="button"
                onClick={() => setLines(lines.filter((_, i) => i !== idx))}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        );
      })}
      <div className="row">
        <button
          className="btn"
          type="button"
          disabled={lines.length >= 80}
          onClick={() => setLines([...lines, blank(day)])}
        >
          <Plus />
          Añadir ejercicio
        </button>
        <small>
          {lines.length} ejercicios ·{" "}
          {new Set(lines.map((l) => l.weekday)).size} días
        </small>
      </div>
      <label>
        Objetivo e indicaciones generales
        <input
          name="details"
          defaultValue={base.details}
          placeholder="Opcional"
        />
      </label>
      {(warning || error) && <p className="error">{warning || error}</p>}
      <div className="actions">
        <button type="button" className="btn" onClick={close}>
          Cancelar
        </button>
        <button disabled={!lines.length || busy} className="btn primary">
          <Dumbbell />
          Asignar rutina
        </button>
      </div>
    </form>
  );
}
export function Workout({
  permitted,
  item,
  member,
  show,
}: {
  permitted: boolean;
  item: Row;
  member: Row;
  show: Show;
}) {
  return (
    <div className="workout stack">
      <div className="row">
        <div>
          <h2>{item.name}</h2>
          <small>
            {member.name} · {short(item.at)}{" "}
            {item.author && " · " + item.author}
          </small>
        </div>
        <div className="flex gap-2">
          {permitted && item.exercises && (
            <button
              className="btn"
              onClick={() =>
                show("routine", { ...item, kind: "", id: undefined })
              }
            >
              <Copy />
              Crear versión
            </button>
          )}
          <button className="btn" onClick={() => window.print()}>
            <Printer />
            Imprimir
          </button>
        </div>
      </div>
      {item.details && <p style={{ whiteSpace: "pre-wrap" }}>{item.details}</p>}
      {days.map((d, i) => {
        const list = item.exercises?.filter((x: Row) => x.weekday === i);
        if (!list?.length) return null;
        return (
          <section key={d}>
            <h3>{d}</h3>
            <table>
              <thead>
                <tr>
                  <th>Ejercicio</th>
                  <th>Series × reps.</th>
                  <th>Pausa</th>
                  <th>Carga</th>
                </tr>
              </thead>
              <tbody>
                {list.map((l: Row, j: number) => (
                  <tr key={j}>
                    <td>
                      {l.exercise}
                      <small>{l.note}</small>
                    </td>
                    <td>
                      {l.sets} × {l.reps}
                    </td>
                    <td>{l.rest} s</td>
                    <td>{l.load == null ? "—" : l.load + " kg"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}
export const measures: Record<string, string> = {
  kg: "Peso (kg)",
  height: "Estatura (cm)",
  fat: "Grasa corporal (%)",
  waist: "Cintura (cm)",
  hip: "Cadera (cm)",
  chest: "Pecho (cm)",
  arm: "Brazo (cm)",
  thigh: "Muslo (cm)",
};
export const measured = (x: Row) => x.measured || x.at.slice(0, 10);
export function Evolution({ records }: { records: Row[] }) {
  const [key, choose] = useState("kg");
  const available = Object.keys(measures).filter((k) =>
    records.some((x) => x[k] != null),
  );
  if (!available.length) return <p>Aún no hay mediciones para este alumno.</p>;
  const k = available.includes(key) ? key : available[0];
  const samples = records
    .filter((x) => x[k] != null)
    .map<Row>((x) => ({ ...x, day: measured(x) }))
    .sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id);
  const first = samples[0][k],
    last = samples[samples.length - 1][k],
    diff = Math.round((last - first) * 100) / 100;
  const unit = measures[k].split("(")[1].slice(0, -1);
  const format = (v: number) => v.toLocaleString("es-CO") + " " + unit;
  return (
    <section className="evolution panel">
      <div className="row">
        <h3>
          <Activity />
          Evolución física
        </h3>
        <select
          aria-label="Medida del gráfico"
          value={k}
          onChange={(e) => choose(e.target.value)}
        >
          {available.map((a) => (
            <option key={a} value={a}>
              {measures[a]}
            </option>
          ))}
        </select>
      </div>
      <div className="selection-summary">
        {[
          ["Inicial", format(first)],
          ["Última", format(last)],
          [
            "Variación",
            samples.length > 1 ? (diff > 0 ? "+" : "") + format(diff) : "—",
          ],
        ].map(([title, value]) => (
          <div key={title}>
            <small>{title}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {samples.length < 2 ? (
        <small>Registra otra medición para comparar el cambio.</small>
      ) : (
        <div style={{ height: 185 }}>
          <ResponsiveContainer>
            <LineChart
              data={samples}
              margin={{ top: 14, right: 25, bottom: 4, left: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="var(--line)"
                strokeDasharray="3 5"
              />
              <XAxis
                dataKey="day"
                tickFormatter={short}
                minTickGap={30}
                fontSize={11}
              />
              <YAxis
                domain={["auto", "auto"]}
                tickFormatter={(n: number) => n.toLocaleString("es-CO")}
                fontSize={11}
              />
              <Tooltip
                labelFormatter={(x) => short(String(x))}
                contentStyle={{
                  background: "var(--panel)",
                  border: "1px solid var(--line)",
                }}
              />
              <Line
                type="linear"
                name={measures[k]}
                dataKey={k}
                stroke="var(--green)"
                strokeWidth={2.5}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
function offset(d: string, n: number) {
  const t = new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function Agenda({
  permitted,
  list,
  members,
  show,
  today,
  physical,
}: {
  list: (key: string) => Row[];
  members: Row[];
  show: Show;
  today: string;
  permitted: (op: string) => boolean;
  physical: boolean;
}) {
  const trainers = list("trainer");
  const [selected, pick] = useState(0),
    [day, setDay] = useState(today);
  const coach = trainers.find((x) => x.id === selected) || trainers[0];
  if (!coach)
    return (
      <section className="panel">
        Crea un entrenador o vincula su cuenta desde Usuarios y roles.
      </section>
    );
  const roster = members.filter((m) => m.trainer === coach.id);
  const start = offset(
    day,
    -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7),
  );
  const events = [...list("session"), ...list("class")]
    .filter((x) => x.trainer === coach.id && !x.cancelled)
    .sort((a, b) => a.date.localeCompare(b.date));
  const current = events.filter((x) => x.date.startsWith(day));
  return (
    <div className="stack">
      <section className="panel agenda">
        <div className="row">
          <h2>
            <CalendarDays />
            Agenda del entrenador
          </h2>
          <select
            aria-label="Entrenador de la agenda"
            value={coach.id}
            onChange={(e) => pick(+e.target.value)}
          >
            {trainers.map((t) => (
              <option value={t.id} key={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <small>
          {[coach.specialty, coach.hours].filter(Boolean).join(" · ")}
        </small>
        <div className="row agenda-tools">
          <div className="flex gap-2">
            <button
              className="btn"
              title="Semana anterior"
              onClick={() => setDay(offset(day, -7))}
            >
              <ChevronLeft />
            </button>
            <button className="btn" onClick={() => setDay(today)}>
              Hoy
            </button>
            <button
              className="btn"
              title="Semana siguiente"
              onClick={() => setDay(offset(day, 7))}
            >
              <ChevronRight />
            </button>
            <input
              type="date"
              aria-label="Día de agenda"
              value={day}
              onChange={(e) => {
                if (e.target.value) setDay(e.target.value);
              }}
            />
          </div>
          <div className="flex gap-2">
            {permitted("class") && (
              <button
                className="btn"
                onClick={() =>
                  show("class", { trainer: coach.id, date: day + "T09:00" })
                }
              >
                <Plus />
                Nueva clase
              </button>
            )}
            {permitted("session") && (
              <button
                className="btn primary"
                disabled={!roster.length}
                onClick={() =>
                  show("session", { trainer: coach.id, date: day + "T09:00" })
                }
              >
                <Plus />
                Sesión individual
              </button>
            )}
          </div>
        </div>
        <div className="sport-tabs">
          {days.map((d, i) => {
            const date = offset(start, i);
            const count = events.filter((x) => x.date.startsWith(date)).length;
            return (
              <button
                key={i}
                aria-pressed={day === date}
                onClick={() => setDay(date)}
              >
                {d.slice(0, 3)} {date.slice(-2)}
                <span>{count || "·"}</span>
              </button>
            );
          })}
        </div>
        {!current.length && (
          <p>Sin sesiones programadas para el {short(day)}.</p>
        )}
        {current.map((x) => (
          <div className="slot" key={x.id}>
            <b>{x.date.slice(11, 16)}</b>
            <div>
              <b>{x.name}</b>
              <small>
                {x.duration || 60} min ·{" "}
                {x.kind === "class"
                  ? x.occupancy + " de " + x.capacity + " cupos"
                  : members.find((m) => m.id === x.member)?.name ||
                    "Sesión individual"}
              </small>
            </div>
            {x.kind === "class" && permitted("reserve") && (
              <button
                className="btn"
                onClick={() => show("reserve", { class: x.id })}
              >
                Reservas
              </button>
            )}
            {permitted("cancel_event") && (
              <button
                className="btn"
                onClick={() => show("cancel_event", { ...x, event: x.kind })}
              >
                Cancelar sesión
              </button>
            )}
          </div>
        ))}
      </section>
      <section className="panel agenda">
        <h2>
          <Users />
          Alumnos asignados · {roster.length}
        </h2>
        {!roster.length && (
          <p>
            Asigna un entrenador desde la ficha de cada miembro para programar
            sesiones individuales.
          </p>
        )}
        {roster.map((m) => (
          <div key={m.id} className="slot">
            <div>
              <b>{m.name}</b>
              <small>
                #{m.id} · {m.status}
              </small>
            </div>
            <button className="btn" onClick={() => show("profile", m)}>
              Ver perfil
            </button>
            {permitted("routine") && (
              <button
                className="btn"
                onClick={() => show("routine", { member: m.id })}
              >
                Rutina
              </button>
            )}
            {physical && (
              <button
                className="btn"
                onClick={() => show("progress", { member: m.id })}
              >
                Medición
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
