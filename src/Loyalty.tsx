import { useState } from "react";
import {
  Award,
  Gift,
  Users,
  Coins,
  Settings2,
  Ticket,
  Plus,
  UserRoundPlus,
} from "lucide-react";
import "./loyalty.css";
type Row = Record<string, any>;
type Props = {
  data: Row;
  list: (kind: string) => Row[];
  show: (modal: string, item?: Row) => void;
  admin: boolean;
  write: boolean;
  table: (
    rows: Row[],
    cols: string,
    actions?: (x: Row) => React.ReactNode,
  ) => React.ReactNode;
};
const fmt = (v: number) => v.toLocaleString("es-CO");
const levels = ["Bronce", "Plata", "Oro"];
function history(p: Props) {
  const names = new Map(p.list("member").map((x) => [x.id, x.name]));
  return [...p.list("points"), ...p.data.expired]
    .sort((a, b) => b.at.localeCompare(a.at) || (b.id || 0) - (a.id || 0))
    .map((x) => ({
      ...x,
      person: names.get(x.member),
      movement: x.points > 0 ? "+" + fmt(x.points) : fmt(x.points),
    }));
}
function description(x: Row, p: Props) {
  if (x.benefit === "Producto")
    return "1 × " + p.list("product").find((a) => a.id === x.value)?.name;
  if (x.benefit === "Descuento") return x.value + " % en una membresía";
  if (x.benefit === "Días extra")
    return x.value + " días en la próxima membresía";
  return "Entrega manual";
}
export function Loyalty(p: Props) {
  const [tab, pick] = useState("Miembros");
  const { rules: c, accounts } = p.data;
  const members: Row[] = p
    .list("member")
    .map((m) => ({ ...m, ...accounts[m.id], expires: accounts[m.id].next }));
  const total = members.reduce((a, m) => a + Math.max(0, m.points), 0);
  const rewards = p.list("reward").filter((x) => p.admin || x.enabled);
  const refs = p.list("referral");
  const names = new Map(members.map((x) => [x.id, x.name]));
  const reversed = new Set(
    p
      .list("points")
      .filter((x) => x.event === "reverse")
      .map((x) => x.origin),
  );
  const earned = new Map(
    p
      .list("points")
      .filter((a) => a.event === "refer")
      .map(
        (a) =>
          [
            a.referred,
            reversed.has(a.id) ? "Bono revertido" : "Bono registrado",
          ] as const,
      ),
  );
  return (
    <div className="club stack">
      <section className="panel club-banner">
        <div>
          <h2>
            <Award /> Programa de puntos{" "}
            <span className="pill">{c.enabled ? "Activo" : "Pausado"}</span>
          </h2>
          <small>
            {c.enabled
              ? "Suma puntos por asistencia, compras, renovaciones y referidos."
              : "La acumulación y los canjes están pausados. Se conservan las fechas de vencimiento."}
          </small>
        </div>
        {p.admin && (
          <button className="btn" onClick={() => p.show("program", c)}>
            <Settings2 />
            Configurar programa
          </button>
        )}
      </section>
      <div className="club-counts">
        {[
          [Coins, "Puntos disponibles", fmt(total)],
          [
            Gift,
            "Canjes",
            p.list("points").filter((x) => x.event === "redeem").length,
          ],
          [Users, "Referidos", refs.length],
        ].map(([Icon, label, count]: any) => (
          <section className="panel" key={label}>
            <Icon />
            <div>
              <small>{label}</small>
              <b>{count}</b>
            </div>
          </section>
        ))}
      </div>
      <div className="profile-tabs">
        {["Miembros", "Recompensas", "Referidos", "Movimientos"].map((k) => (
          <button key={k} aria-pressed={tab === k} onClick={() => pick(k)}>
            {k}
          </button>
        ))}
      </div>
      {tab === "Miembros" &&
        p.table(members, "name doc level points expires code", (m) => (
          <button className="btn" onClick={() => p.show("wallet", m)}>
            Ver puntos
          </button>
        ))}
      {tab === "Recompensas" && (
        <>
          <div className="row">
            <h2>Catálogo de recompensas</h2>
            {p.admin && (
              <button className="btn primary" onClick={() => p.show("reward")}>
                <Plus />
                Nueva recompensa
              </button>
            )}
          </div>
          <div className="club-rewards">
            {rewards.map((x) => (
              <section className="panel stack" key={x.id}>
                <div className="row">
                  <Ticket />
                  <span className="pill">
                    {x.enabled ? levels[x.rank] : "Pausada"}
                  </span>
                </div>
                <h2>{x.name}</h2>
                <small>{description(x, p)}</small>
                <div className="row">
                  <b>{fmt(x.cost)} pts</b>
                  {p.admin && (
                    <button className="btn" onClick={() => p.show("reward", x)}>
                      Editar
                    </button>
                  )}
                </div>
              </section>
            ))}
          </div>
          {!rewards.length && (
            <p className="panel">
              Aún no hay recompensas. El administrador puede añadir productos,
              descuentos, días de membresía o beneficios de entrega manual.
            </p>
          )}
        </>
      )}
      {tab === "Referidos" && (
        <>
          <p>
            Registra el código de quien recomendó PowerGym en la ficha de puntos
            del nuevo miembro, antes de su primera membresía. El bono se
            acredita al completar el pago.
          </p>
          {p.table(
            refs.map((x) => ({
              ...x,
              sponsor: names.get(x.sponsor),
              status: earned.get(x.member) ?? "Sin bono",
            })),
            "at name sponsor code status",
          )}
        </>
      )}
      {tab === "Movimientos" &&
        p.table(history(p), "at person name movement expires actor")}
    </div>
  );
}
export function Wallet({ p, member }: { p: Props; member: number }) {
  const m = p.data.accounts[member],
    c = p.data.rules;
  const link = p.list("referral").find((x) => x.member === member);
  const eligible =
    !link &&
    !p
      .list("sub")
      .some((a) => a.member === member || a.members?.includes(member));
  const rewards = p.list("reward").filter((a) => a.enabled);
  const coupons = p.list("promo").filter((a) => a.member === member && !a.uses);
  const next = m.rank === 0 ? c.silver : c.gold;
  return (
    <div className="club stack">
      <section className="panel club-balance">
        <div className="row">
          <h2>
            <Award />
            {p.list("member").find((x) => x.id === member)?.name}
          </h2>
          <b className="pill">{m.level}</b>
        </div>
        <strong>{fmt(m.points)} pts</strong>
        <small>
          {m.months} meses desde el alta · {fmt(m.score)} puntos históricos
          netos
        </small>
        {m.rank < 2 && (
          <>
            <progress max={next} value={Math.max(0, m.score)} />
            <small>
              Faltan {fmt(next - m.score)} pts para {levels[m.rank + 1]}
            </small>
          </>
        )}
        {m.next && (
          <p>
            {fmt(m.due)} pts vencen el {m.next.split("-").reverse().join("/")}
          </p>
        )}
        {m.points < 0 && (
          <p>
            Los próximos puntos compensarán el saldo negativo por devoluciones o
            cancelaciones.
          </p>
        )}
      </section>
      <div className="row">
        <div>
          <small>Código de referido</small>
          <h2>{m.code}</h2>
        </div>
        {eligible && p.write && c.enabled && (
          <button className="btn" onClick={() => p.show("refer", { member })}>
            <UserRoundPlus />
            ¿Quién lo recomendó?
          </button>
        )}
        {link && <small>Referido por {link.code}</small>}
      </div>
      {coupons.length > 0 && (
        <>
          <h2>Cupones para la próxima membresía</h2>
          {coupons.map((x) => (
            <div className="panel row" key={x.id}>
              {x.name}
              <b>{x.code}</b>
            </div>
          ))}
        </>
      )}
      <h2>Recompensas</h2>
      {!c.enabled ? (
        <small>El programa está pausado.</small>
      ) : !rewards.length ? (
        <small>El catálogo está vacío.</small>
      ) : (
        rewards.map((x) => (
          <div key={x.id} className="row panel">
            <div>
              <b>{x.name}</b>
              <p>
                {description(x, p)} · {fmt(x.cost)} pts
              </p>
            </div>
            {p.write && (
              <button
                disabled={m.points < x.cost || m.rank < x.rank}
                className="btn"
                onClick={() =>
                  p.show("redeem", { ...x, member, version: m.version })
                }
              >
                {m.rank < x.rank
                  ? "Desde " + levels[x.rank]
                  : m.points < x.cost
                    ? "Faltan " + fmt(x.cost - m.points) + " pts"
                    : "Canjear"}
              </button>
            )}
          </div>
        ))
      )}
      <h2>Historial de puntos</h2>
      {p.table(
        history(p).filter((x) => x.member === member),
        "at name movement expires",
      )}
    </div>
  );
}

export function LoyaltyForm({
  p,
  item,
  op,
  run,
  busy,
}: {
  p: Props;
  item: Row;
  op: string;
  run: (op: string, v: Row) => void;
  busy: boolean;
}) {
  const [type, setType] = useState(item.benefit || "Producto");
  const [confirmed, setConfirmed] = useState(false);
  const [code, setCode] = useState("");
  const owner = p
    .list("member")
    .find((x) => p.data.accounts[x.id].code === code.trim().toUpperCase());
  const member = p.list("member").find((x) => x.id === item.member);
  const field = (name: string, label: string, min = 0, max = 100000000) => (
    <label>
      {label}
      <input
        type="number"
        required
        name={name}
        defaultValue={item[name]}
        min={min}
        max={max}
      />
    </label>
  );
  const enable = (label: string) => (
    <label className="gate-check">
      <input
        type="checkbox"
        name="enabled"
        defaultChecked={item.enabled ?? true}
      />
      {label}
    </label>
  );
  return (
    <form
      className="stack club-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const v: Row = {
          id: item.id,
          member: item.member,
          revision: item.revision,
          version: item.version,
          enabled: form.has("enabled"),
        };
        form.forEach((a, k) => {
          if (k !== "enabled")
            v[k] = ["code", "name", "benefit"].includes(k) ? a : Number(a);
        });
        run(op, v);
      }}
    >
      {op === "program" && (
        <>
          {enable("Activar acumulación y canjes")}
          <h2>Acumulación</h2>
          <div className="gate-fields">
            {field("visit", "Primera entrada del día · pts")}
            {field("renew", "Renovación pagada · pts")}
            {field("step", "Pesos por punto en ventas")}
            {field("refer", "Por referido pagado · pts")}
            {field("expiry", "Vigencia de nuevos puntos · días", 0, 3650)}
          </div>
          <small>
            Usa cero para desactivar una fuente o para dar puntos sin
            vencimiento. Los cambios se aplican a movimientos nuevos.
          </small>
          <h2>Categorías y permanencia</h2>
          <div className="gate-fields">
            {field("silver", "Plata desde · pts", 1)}
            {field("silver_bonus", "Extra por renovación Plata · pts")}
            {field("gold", "Oro desde · pts", 1)}
            {field("gold_bonus", "Extra por renovación Oro · pts")}
            {field("months", "Antigüedad mínima · meses", 1, 600)}
            {field("bonus", "Extra por permanencia · pts")}
          </div>
          <small>
            La categoría se basa en los puntos netos ganados. Los canjes y
            vencimientos no reducen la categoría. La permanencia se cuenta desde
            el alta y se premia al renovar.
          </small>
        </>
      )}
      {op === "reward" && (
        <>
          <label>
            Nombre
            <input
              required
              name="name"
              maxLength={80}
              defaultValue={item.name}
            />
          </label>
          <div className="gate-fields">
            <label>
              Beneficio
              <select
                name="benefit"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {["Producto", "Descuento", "Días extra", "Entrega manual"].map(
                  (a) => (
                    <option key={a}>{a}</option>
                  ),
                )}
              </select>
            </label>
            <div key={type}>
              {type === "Producto" ? (
                <label>
                  Producto · una unidad
                  <select name="value" required defaultValue={item.value || ""}>
                    <option value="">Seleccionar</option>
                    {p.list("product").map((x) => (
                      <option value={x.id} key={x.id}>
                        {x.name} · {x.available} disponibles
                      </option>
                    ))}
                  </select>
                </label>
              ) : type === "Descuento" ? (
                field("value", "Descuento (%)", 1, 100)
              ) : type === "Días extra" ? (
                field("value", "Días adicionales", 1, 365)
              ) : (
                <small>Entrega el beneficio al confirmar el canje.</small>
              )}
            </div>
            {field("cost", "Costo en puntos", 1)}
            <label>
              Categoría mínima
              <select name="rank" defaultValue={item.rank || 0}>
                {levels.map((l, i) => (
                  <option key={l} value={i}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {enable("Disponible para canje")}
        </>
      )}
      {op === "refer" && (
        <>
          <h2>{member?.name}</h2>
          <label>
            Código de quien lo recomendó
            <input
              name="code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="PG-R…"
            />
          </label>
          <small>
            {owner
              ? "Referente · " + owner.name
              : "Solicita el código del miembro que lo invitó."}{" "}
            Este vínculo se registra una sola vez.
          </small>
        </>
      )}
      {op === "redeem" && (
        <>
          <h2>{item.name}</h2>
          <p>
            {member?.name} · {description(item, p)}
          </p>
          <section className="panel row">
            <b>−{fmt(item.cost)} pts</b>
            <b>
              Saldo final ·{" "}
              {fmt(p.data.accounts[item.member].points - item.cost)} pts
            </b>
          </section>
          <label className="gate-check">
            <input
              type="checkbox"
              required
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            {["Descuento", "Días extra"].includes(type)
              ? "Confirmo la emisión de un cupón personal de un solo uso."
              : "Confirmo la entrega de la recompensa."}
          </label>
        </>
      )}
      <button
        className="btn primary"
        disabled={
          busy || (op === "redeem" && !confirmed) || (op === "refer" && !owner)
        }
      >
        {op === "redeem"
          ? "Confirmar canje"
          : op === "refer"
            ? "Vincular referido"
            : op === "reward"
              ? "Guardar recompensa"
              : "Guardar programa"}
      </button>
    </form>
  );
}
