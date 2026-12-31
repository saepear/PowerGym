import { useState, useRef, useEffect } from "react";
import * as I from "lucide-react";
type Row = Record<string, any>;
export const normalize = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export const subtitles: Record<string, string> = {
  member:
    "Busca por nombre, documento o teléfono y abre el perfil para gestionar el plan.",
  plan: "Consulta tarifas, vigencias y saldos de las membresías.",
  promo:
    "Gestiona los descuentos y revisa cuántas veces se ha usado cada código.",
  loyalty:
    "Consulta saldos, gestiona recompensas y reconoce la permanencia de tus miembros.",
  communications:
    "Programa recordatorios, gestiona autorizaciones y revisa el historial de WhatsApp.",
  access: "Identifica al miembro con su documento, tarjeta o carné QR.",
  shift: "Revisa el efectivo esperado y concilia los movimientos del turno.",
  sale: "Consulta los comprobantes y las devoluciones de productos.",
  product: "Controla unidades, lotes y proveedores desde un solo lugar.",
  machine: "Consulta el estado de las máquinas y programa su próxima revisión.",
  trainer: "Organiza las sesiones y consulta los alumnos de cada entrenador.",
  routine: "Consulta los entrenamientos semanales y el historial de versiones.",
  progress:
    "Elige un alumno para comparar sus mediciones a lo largo del tiempo.",
  class: "Consulta cupos, reservas y listas de espera por sesión.",
  finance: "Compara el flujo de caja y la utilidad estimada del mes.",
  report: "Revisa ingresos, renovaciones y asistencia del gimnasio.",
  user: "Gestiona las cuentas del equipo, sus permisos y su acceso.",
  audit: "Consulta quién realizó cada acción y qué campos cambiaron.",
  settings:
    "Personaliza el espacio de trabajo, las alertas y las copias locales.",
};
export const modalIcons: Record<string, I.LucideIcon> = {
  profile: I.ContactRound,
  member: I.UserRoundPlus,
  plan: I.CreditCard,
  subscribe: I.BadgeCheck,
  promo: I.BadgePercent,
  access: I.Scan,
  card: I.QrCode,
  receipt: I.ReceiptText,
  alerts: I.Bell,
  search: I.Search,
  open: I.Wallet,
  close: I.Calculator,
  stock: I.PackagePlus,
  sale: I.ShoppingBag,
  refund: I.Undo2,
  pay: I.Banknote,
  product: I.Package,
  supplier: I.Truck,
  movement: I.ArrowLeftRight,
  reverse: I.Undo2,
  trainer: I.Contact,
  session: I.CalendarPlus,
  routine: I.Dumbbell,
  workout: I.Dumbbell,
  progress: I.Activity,
  class: I.CalendarDays,
  reserve: I.Ticket,
  machine: I.BicepsFlexed,
  service: I.Wrench,
  settings: I.Settings,
  user: I.UserCog,
  account: I.ShieldCheck,
  permissions: I.ShieldCheck,
  journal: I.History,
  restore: I.DatabaseBackup,
  link: I.Link2,
  secret: I.KeyRound,
  new_code: I.KeyRound,
  reset_password: I.KeyRound,
  change_password: I.KeyRound,
  cancel: I.CircleAlert,
  cancel_event: I.CalendarX,
  confirm: I.CircleAlert,
};
export function Palette({
  pages,
  allowed,
  members,
  go,
  profile,
}: {
  pages: Row;
  allowed: string[];
  members: Row[];
  go: (k: string) => void;
  profile: (x: Row) => void;
}) {
  const [term, setTerm] = useState(""),
    [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const match = (value: string) => normalize(value).includes(normalize(term));
  const results = [
    ...allowed
      .filter((k) => match(pages[k][0]))
      .map((k) => ({
        name: pages[k][0],
        icon: pages[k][1],
        hint: pages[k][2],
        run: () => go(k),
      })),
    ...members
      .filter((m) => match([m.name, m.doc, m.phone, "#" + m.id].join(" ")))
      .slice(0, 25)
      .map((m) => ({
        name: m.name,
        icon: I.UserRound,
        hint: m.doc || "#" + m.id,
        run: () => profile(m),
      })),
  ];
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <div className="palette">
      <div className="input">
        <I.Search />
        <input
          aria-label="Buscar módulos o miembros"
          placeholder="Buscar módulo, nombre, teléfono o documento"
          autoFocus
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (!results.length) return;
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              setActive(
                (active + (e.key === "ArrowUp" ? -1 : 1) + results.length) %
                  results.length,
              );
            }
            if (e.key === "Enter") results[active]?.run();
          }}
        />
      </div>
      <div ref={list} className="palette-list">
        {results.map(({ name, icon: Icon, hint, run }, i) => (
          <button
            key={i}
            className="option"
            data-active={i === active}
            onMouseMove={() => setActive(i)}
            onClick={run}
          >
            <Icon />
            {name}
            <small>{hint}</small>
          </button>
        ))}
        {!results.length && (
          <p>No encontramos resultados. Prueba con otra palabra o documento.</p>
        )}
      </div>
      <small>↑ ↓ para navegar · Intro para abrir · Esc para cerrar</small>
    </div>
  );
}
export function RowMenu({
  menu,
  close,
  filter,
}: {
  menu: { x: number; y: number; value: string };
  close: () => void;
  filter: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const out = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("pointerdown", out, true);
    document.addEventListener("scroll", out, true);
    window.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", out, true);
      document.removeEventListener("scroll", out, true);
      window.removeEventListener("keydown", key, true);
    };
  }, []);
  return (
    <div
      className="cell-menu"
      ref={ref}
      style={{
        left: Math.max(8, Math.min(menu.x, innerWidth - 242)),
        top: Math.max(8, Math.min(menu.y, innerHeight - 130)),
      }}
    >
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(menu.value);
            close();
          } catch {
            setFailed(true);
          }
        }}
      >
        <I.Copy />
        Copiar valor
      </button>
      <button
        onClick={() => {
          filter();
          close();
        }}
      >
        <I.Filter />
        Filtrar por este valor
      </button>
      {failed && <small>No se pudo copiar</small>}
    </div>
  );
}
export function ChoiceSearch({
  items,
  caption,
  value,
  onChange,
  required,
  name,
}: {
  items: Row[];
  caption: string;
  value: any;
  onChange: (x: string) => void;
  required: boolean;
  name: string;
}) {
  const [q, setQ] = useState(""),
    [open, toggle] = useState(false);
  const [idx, setIdx] = useState(0);
  const results = items
    .filter((a) =>
      normalize([a.name, a.doc, a.phone, a.id, a.date].join(" ")).includes(
        normalize(q),
      ),
    )
    .slice(0, 30);
  const selected = items.find((x) => String(x.id) === String(value));
  const text = (x: Row) =>
    [x.name, x.doc || x.date?.replace("T", " ") || "#" + x.id].join(" · ");
  const box = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.setCustomValidity(
      required && !selected ? "Selecciona un resultado de la lista" : "",
    );
  }, [required, selected]);
  useEffect(() => {
    box.current?.children[idx]?.scrollIntoView({ block: "nearest" });
  }, [idx]);
  function choose(a: Row) {
    onChange(String(a.id));
    input.current?.blur();
    toggle(false);
    setQ("");
  }
  return (
    <span
      className="chooser"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          toggle(false);
          setQ("");
        }
      }}
    >
      <input
        ref={input}
        type="search"
        autoComplete="off"
        aria-label={"Buscar " + caption}
        placeholder={selected ? text(selected) : "Escribe para buscar…"}
        value={open ? q : selected ? text(selected) : ""}
        onFocus={() => {
          toggle(true);
          setIdx(0);
        }}
        onClick={() => toggle(true)}
        onChange={(e) => {
          setQ(e.target.value);
          onChange("");
          toggle(true);
          setIdx(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && open) {
            e.preventDefault();
            if (results[idx]) choose(results[idx]);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            toggle(true);
            setIdx((i) =>
              Math.max(
                0,
                Math.min(
                  i + (e.key === "ArrowDown" ? 1 : -1),
                  results.length - 1,
                ),
              ),
            );
          }
        }}
      />
      {open && (
        <span className="choices" ref={box}>
          {results.map((a, i) => (
            <button
              key={a.id}
              type="button"
              data-active={i === idx}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(a)}
            >
              {text(a)}
            </button>
          ))}
          {!results.length && <small>Sin coincidencias</small>}
        </span>
      )}
      <input type="hidden" name={name} value={value || ""} />
    </span>
  );
}
