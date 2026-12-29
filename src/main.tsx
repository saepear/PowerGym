import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { create } from "zustand";
import { motion, MotionConfig } from "motion/react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type SortingState,
} from "@tanstack/react-table";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import * as I from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";

type Row = Record<string, any>;
const native = isTauri();
const pages: Record<string, [string, I.LucideIcon, string]> = {
  home: ["Panel general", I.LayoutDashboard, "General"],
  member: ["Miembros", I.Users, "General"],
  plan: ["Membresías", I.CreditCard, "General"],
  promo: ["Promociones", I.BadgePercent, "General"],
  access: ["Control de acceso", I.ScanLine, "General"],
  shift: ["Caja", I.Wallet, "Operaciones"],
  sale: ["Ventas", I.ShoppingBag, "Operaciones"],
  product: ["Inventario", I.Package, "Operaciones"],
  machine: ["Equipamiento", I.BicepsFlexed, "Operaciones"],
  trainer: ["Entrenadores", I.Contact, "Área deportiva"],
  routine: ["Rutinas", I.Dumbbell, "Área deportiva"],
  progress: ["Progreso físico", I.Activity, "Área deportiva"],
  class: ["Clases", I.CalendarDays, "Área deportiva"],
  finance: ["Finanzas", I.ChartNoAxesCombined, "Administración"],
  report: ["Reportes", I.ChartPie, "Administración"],
  user: ["Usuarios y roles", I.ShieldCheck, "Administración"],
  audit: ["Auditoría", I.History, "Administración"],
  settings: ["Configuración", I.Settings, "Administración"],
};
const labels: Row = {
  name: "Nombre",
  doc: "Documento",
  code: "Código",
  discount_kind: "Tipo de descuento",
  discount_value: "Valor del descuento",
  phone: "Teléfono",
  email: "Correo",
  emergency: "Contacto de emergencia",
  notes: "Observaciones",
  trainer: "Entrenador",
  photo: "Fotografía",
  file: "Documento adjunto",
  price: "Precio",
  days: "Duración en días",
  limit: "Visitas máximas (0 sin límite)",
  family_limit: "Integrantes del plan familiar",
  family_members: "Documentos de familiares separados por coma",
  promo: "Código promocional",
  benefits: "Beneficios",
  member: "Miembro",
  plan: "Plan",
  discount: "Descuento ($)",
  paid: "Pago inicial ($)",
  method: "Método de pago",
  amount: "Monto ($)",
  reason: "Motivo",
  opening: "Fondo inicial ($)",
  actual: "Efectivo contado ($)",
  type: "Movimiento",
  cost: "Costo ($)",
  supplier: "Proveedor",
  min: "Stock mínimo",
  expires: "Vencimiento",
  product: "Producto",
  qty: "Cantidad",
  hours: "Horario",
  specialty: "Especialidad",
  details: "Detalle",
  kg: "Peso (kg)",
  date: "Fecha y hora",
  capacity: "Capacidad",
  class: "Clase",
  location: "Ubicación",
  acquired: "Adquisición",
  state: "Estado",
  next: "Próxima revisión",
  machine: "Equipo",
  role: "Rol",
  password: "Contraseña",
  physical: "Permitir acceso al progreso físico",
  at: "Registro",
  status: "Resultado",
  end: "Vencimiento",
  start: "Inicio",
  used: "Visitas",
  balance: "Saldo",
  closed: "Cierre",
  expected: "Efectivo esperado",
  diff: "Diferencia",
  category: "Categoría",
  actor: "Usuario",
  target: "Registro afectado",
  operator: "Operador",
  subscription: "Membresía",
  count: "Entradas",
  value: "Ingresos",
  max: "Usos máximos (0 sin límite)",
  total: "Total",
  occupancy: "Reservas",
};
const forms: Record<string, [string, string]> = {
  setup: ["Crear administrador", "capacity name password"],
  login: ["Iniciar sesión", "name password"],
  member: [
    "Nuevo miembro",
    "name doc phone? email? code? trainer? emergency? notes? photo? file?",
  ],
  plan: ["Nuevo plan", "name price days limit family_limit benefits?"],
  promo: ["Nueva promoción", "name code kind value max expires?"],
  subscribe: [
    "Asignar o renovar membresía",
    "member plan promo? family_members? discount paid method",
  ],
  pay: ["Registrar abono", "amount method"],
  cancel: ["Cancelar membresía", "reason"],
  open: ["Abrir caja", "opening"],
  close: ["Cerrar caja", "actual"],
  movement: ["Registrar movimiento", "type name amount method"],
  sale: ["Nueva venta", "product qty method member?"],
  product: ["Nuevo producto", "name price cost min supplier? expires?"],
  stock: ["Ajustar existencias", "product type qty reason"],
  trainer: ["Nuevo entrenador", "name phone? hours? specialty?"],
  routine: ["Asignar rutina", "member name details"],
  progress: ["Registrar medición", "member kg details?"],
  class: ["Nueva clase", "name trainer? date capacity"],
  reserve: ["Gestionar reserva", "class member"],
  machine: ["Nuevo equipo", "name location? acquired? cost state next?"],
  service: ["Registrar mantenimiento", "machine state cost next? details"],
  settings: ["Editar establecimiento", "capacity"],
  user: ["Nuevo usuario", "name password role physical?"],
};
const opts: Row = {
  role: ["Quiosco", "Recepción", "Entrenador", "Administrador"],
  method: ["Efectivo", "Tarjeta", "Transferencia"],
  state: ["Operativa", "En mantenimiento", "Fuera de servicio"],
  kind: ["Porcentaje", "Fijo"],
};
const money = (x: number) => "$" + x.toLocaleString("es-CO");
const sum = (a: Row[], k = "amount") => a.reduce((x, b) => x + (b[k] || 0), 0);
const date = (s: string) =>
  s
    ? s.slice(0, 10).split("-").reverse().join("/") + " " + s.slice(11, 16)
    : "—";
const useUI = create<{
  page: string;
  modal: string;
  item: Row;
  show: (modal?: string, item?: Row) => void;
  go: (page: string) => void;
}>((set) => ({
  page: "home",
  modal: "",
  item: {},
  show: (modal = "", item = {}) => set({ modal, item }),
  go: (page) => set({ page, modal: "", item: {} }),
}));
const brand = (
  <div className="brand">
    <img src="/power.svg" />
    Power<span>Gym</span>
  </div>
);
function WindowBar() {
  if (!native) return null;
  const win = getCurrentWindow();
  return (
    <div className="window" data-tauri-drag-region>
      <img src="/power.svg" />
      PowerGym
      <div className="grow" data-tauri-drag-region />
      <button title="Minimizar" onClick={() => win.minimize()}>
        <I.Minus />
      </button>
      <button title="Maximizar" onClick={() => win.toggleMaximize()}>
        <I.Square />
      </button>
      <button title="Cerrar" onClick={() => win.close()}>
        <I.X />
      </button>
    </div>
  );
}
function Table({
  rows,
  cols,
  actions,
  compact = false,
  empty = "Sin registros todavía",
}: {
  rows: Row[];
  cols: string;
  actions?: (x: Row) => React.ReactNode;
  compact?: boolean;
  empty?: string;
}) {
  const [q, Q] = useState(""),
    [sort, S] = useState<SortingState>([]),
    [from, F] = useState(""),
    [to, T] = useState("");
  const keys = cols.split(" ");
  const data = rows.filter(
    (x) =>
      (!from || x.at >= from) &&
      (!to || x.at < to + " 99") &&
      keys.some((k) =>
        String(x[k] ?? "")
          .toLowerCase()
          .includes(q.toLowerCase()),
      ),
  );
  const table = useReactTable<Row>({
    data,
    columns: keys.map((k) => ({
      accessorKey: k,
      header: labels[k],
      cell: ({ getValue }) => {
        const a: any = getValue();
        if (a == null || a === "") return "—";
        if (
          "price amount paid cost balance opening expected actual diff value total"
            .split(" ")
            .includes(k)
        )
          return money(a);
        if (
          "at date next acquired start end closed expires"
            .split(" ")
            .includes(k)
        )
          return date(a);
        if (k === "status" || k === "state")
          return (
            <span
              className={
                "pill " +
                ([
                  "Denegado",
                  "Vencida",
                  "Deshabilitado",
                  "Fuera de servicio",
                  "Sin plan",
                ].includes(a)
                  ? "red"
                  : ["Congelada", "Programada", "En mantenimiento"].includes(a)
                    ? "orange"
                    : "")
              }
            >
              {a}
            </span>
          );
        return String(a);
      },
    })),
    state: { sorting: sort },
    onSortingChange: S,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  });
  function csv() {
    const content = [
      keys.map((k) => labels[k]),
      ...data.map((x) => keys.map((k) => x[k])),
    ]
      .map((row) =>
        row
          .map(
            (a) =>
              '"' +
              String(a ?? "")
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(";"),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.download = "PowerGym.csv";
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + content], { type: "text/csv" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  return (
    <div className="panel table">
      {!compact && (
        <div className="tools">
          <div className="input">
            <I.Search />
            <input
              placeholder="Buscar en la tabla"
              value={q}
              onChange={(e) => {
                Q(e.target.value);
                table.setPageIndex(0);
              }}
            />
          </div>
          {cols.includes("at ") && (
            <>
              <input
                aria-label="Desde"
                type="date"
                value={from}
                onChange={(e) => {
                  F(e.target.value);
                  table.setPageIndex(0);
                }}
              />
              –
              <input
                aria-label="Hasta"
                type="date"
                value={to}
                onChange={(e) => {
                  T(e.target.value);
                  table.setPageIndex(0);
                }}
              />
            </>
          )}
          <button className="btn ml-auto" onClick={csv}>
            <I.Download />
            CSV
          </button>
        </div>
      )}
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {table.getHeaderGroups()[0].headers.map((h) => (
                <th key={h.id} onClick={h.column.getToggleSortingHandler()}>
                  {String(h.column.columnDef.header)}{" "}
                  {h.column.getIsSorted() === "asc"
                    ? "↑"
                    : h.column.getIsSorted()
                      ? "↓"
                      : ""}
                </th>
              ))}
              {actions && <th />}
            </tr>
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((c) => (
                  <td key={c.id}>
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
                {actions && (
                  <td>
                    <div className="flex gap-2 justify-end">
                      {actions(row.original)}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!data.length && (
        <div className="empty">
          <I.Inbox />
          {q || from || to ? "Sin coincidencias" : empty}
        </div>
      )}
      {table.getPageCount() > 1 && (
        <div className="tools justify-end">
          {table.getState().pagination.pageIndex + 1} / {table.getPageCount()}
          <button
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <I.ChevronLeft />
          </button>
          <button
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <I.ChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
async function request(op: string, v: Row) {
  const res: any = native
    ? await invoke("execute", { op, v })
    : await fetch("/preview", {
        method: "POST",
        body: JSON.stringify({ op, v }),
      }).then((r) => r.json());
  if (res.error) throw res.error;
  return res;
}
function signal(ok: boolean) {
  try {
    const context = new AudioContext(),
      oscillator = context.createOscillator(),
      gain = context.createGain();
    oscillator.frequency.value = ok ? 880 : 185;
    gain.gain.setValueAtTime(0.09, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.29);
    oscillator.connect(gain).connect(context.destination);
    oscillator.onended = () => context.close();
    oscillator.start();
    oscillator.stop(context.currentTime + 0.3);
  } catch {}
}
function App() {
  const [media, mediaSet] = useState<Row>({});
  const { page, go, modal, show, item } = useUI();
  const [snap, set] = useState<Row>({}),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [toast, N] = useState(""),
    [small, C] = useState(false),
    [light, L] = useState(localStorage.theme === "light"),
    [reduce, R] = useState(localStorage.reduce === "1"),
    [period, P] = useState("Hoy"),
    [exit, X] = useState(false),
    [subscriptionPlan, setSubscriptionPlan] = useState(""),
    [key, K] = useState(""),
    [query, Q] = useState(""),
    [receipt, H] = useState<Row>({});
  const lock = useRef(false),
    timer = useRef(0),
    scan = useRef<HTMLInputElement>(null);
  const user = snap.user || {},
    admin = user.role === "Administrador",
    desk = admin || user.role === "Recepción",
    sport = admin || user.role === "Entrenador";
  const list = (k: string): Row[] => snap.data?.[k] || [],
    get = (k: string, id: number) => list(k).find((x) => x.id === id) || {};
  const gym: Row = { ...(list("settings")[0] || {}), name: "PowerGym" },
    today = snap.today || "",
    month = today.slice(0, 7),
    shift = list("shift").find((x) => !x.closed);
  const subs = list("sub"),
    payments = list("payment"),
    members = list("member").map((m) => {
      const plans = subs.filter((x) => x.member === m.id && !x.cancel);
      const a =
        plans.find((x) => x.active) || plans.find((x) => x.freeze) || plans[0];
      return {
        ...m,
        plan: a?.name,
        end: a?.end,
        status: !a
          ? "Sin plan"
          : a.active
            ? "Activa"
            : a.freeze
              ? "Congelada"
              : a.start > today
                ? "Programada"
                : "Vencida",
      } as Row;
    });
  useEffect(() => {
    let live = true;
    mediaSet({});
    if (modal === "profile" && desk)
      request("media", { id: item.id })
        .then((a) => {
          if (live) mediaSet(a);
        })
        .catch((e) => {
          if (live) E(String(e));
        });
    return () => {
      live = false;
    };
  }, [item.id, modal, desk]);
  const allowed =
    user.role === "Quiosco"
      ? ["access"]
      : Object.keys(pages).filter((k) =>
          k === "progress"
            ? user.physical
            : admin ||
              (desk
                ? "home member plan access shift sale product class"
                : "member routine class trainer"
              )
                .split(" ")
                .includes(k),
        );
  const access = list("access"),
    entries = access.filter((x) => x.status === "Entrada"),
    inside = members.filter((m) => m.inside),
    active = members.filter((x) => x.status === "Activa"),
    due = active.filter(
      (x) =>
        Date.parse(x.end) - Date.parse(today) < 7 * 86400000 &&
        !subs.some((a) => a.member === x.id && !a.cancel && a.start > x.end),
    ),
    pct = Math.round((100 * inside.length) / (gym.capacity || 1));
  const alerts = [
    ...due.map((m) => m.name + " · Vence el " + date(m.end)),
    ...list("product")
      .filter((x) => x.qty <= x.min)
      .map((x) => x.name + " · Stock bajo (" + x.qty + ")"),
    ...list("machine")
      .filter((x) => x.next && x.next <= today)
      .map((x) => x.name + " · Revisión pendiente"),
  ];
  const current = payments.filter((x) => x.at.startsWith(month)),
    income = (a: Row[]) => sum(a.filter((x) => x.amount > 0));
  async function run(op: string, v: Row = {}) {
    if (lock.current) return;
    lock.current = true;
    B(true);
    E("");
    try {
      const res = await request(op, v);
      set(res);
      if (!res.user) {
        go("home");
        if (op === "login" || op === "setup") throw "No se pudo iniciar sesión";
        return;
      }
      if (["setup", "login"].includes(op))
        go(
          res.user.role === "Quiosco"
            ? "access"
            : res.user.role === "Entrenador"
              ? "member"
              : "home",
        );
      else if (op === "access") {
        K("");
        signal(res.result.status !== "Denegado");
        show("result", res.result);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          if (useUI.getState().modal === "result") {
            show();
            scan.current?.focus();
          }
        }, 2800);
      } else if (op !== "read") {
        show();
        const pay = res.data.payment?.[0];
        if (
          op === "sale" ||
          op === "pay" ||
          (op === "subscribe" && v.paid > 0)
        ) {
          H(pay);
          show("receipt");
        } else if (op === "member")
          show(
            "profile",
            res.data.member.find((x: Row) => x.id === res.target),
          );
        else {
          N(op === "backup" ? res.result : "Cambios guardados");
          window.setTimeout(() => N(""), op === "backup" ? 10000 : 2600);
        }
      }
    } catch (e) {
      E(String(e));
    } finally {
      B(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    run("read");
    const clock = setInterval(() => {
      if (
        useUI.getState().modal === "" &&
        document.visibilityState === "visible"
      )
        run("read");
    }, 60000);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    Q("");
    E("");
    if (modal !== "subscribe") setSubscriptionPlan("");
    if (page === "access" && !modal) scan.current?.focus();
  }, [modal, page]);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (!user.id) return;
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show("search");
      }
      if (e.key === "F2" && desk && !modal) {
        e.preventDefault();
        go("access");
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [user.id, modal]);
  const btn = (
    action: string,
    label?: string,
    data: Row = {},
    primary = false,
    Icon?: I.LucideIcon,
  ) => (
    <button
      className={"btn " + (primary ? "primary" : "")}
      onClick={() => show(action, data)}
    >
      {Icon ? <Icon /> : primary ? <I.Plus /> : null}
      {label || forms[action][0]}
    </button>
  );
  function form(op: string) {
    const edit = item.kind === op,
      base = op === "settings" ? gym : item;
    async function submit(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const v: Row = { id: base.id, member: base.member };
      for (const [k, x] of new FormData(e.currentTarget)) {
        if (typeof x !== "string") {
          if (!x.size) {
            v[k] = base[k];
            continue;
          }
          if (
            x.size > 1500000 ||
            !(
              k === "photo" ? /^image\/(jpeg|png|webp)$/ : /^application\/pdf$/
            ).test(x.type)
          ) {
            E("Usa una imagen o PDF de hasta 1,5 MB");
            return;
          }
          v[k] = await new Promise((resolve) => {
            const f = new FileReader();
            f.onload = () => resolve(f.result);
            f.readAsDataURL(x);
          });
        } else v[k] = numbers.includes(k) ? Number(x) : x;
      }
      v.physical = v.physical === "on";
      run(op, v);
    }
    const numbers =
      "price days limit family_limit discount paid amount opening actual cost min qty kg capacity member plan trainer product machine class value max".split(
        " ",
      );
    return (
      <form key={op} onSubmit={submit}>
        {op === "reserve" && (
          <p>
            Selecciona una clase y un miembro. Si ya tiene una reserva, se
            cancelará.
          </p>
        )}
        {op === "subscribe" && (
          <>
            <div className="guided-intro">
              <div className="guided-step">
                <b>1</b>
                <span>
                  <strong>Selecciona el miembro</strong>
                  <small>Busca por nombre o documento.</small>
                </span>
              </div>
              <div className="guided-step">
                <b>2</b>
                <span>
                  <strong>Elige el plan</strong>
                  <small>
                    La renovación empieza al terminar el plan actual.
                  </small>
                </span>
              </div>
              <div className="guided-step">
                <b>3</b>
                <span>
                  <strong>Confirma el cobro</strong>
                  <small>Admite pago completo o abono parcial.</small>
                </span>
              </div>
            </div>
            <div className="modal-note">
              <I.Info /> Para registrar un pago debes tener una caja abierta. El
              saldo pendiente se podrá abonar después desde el perfil del
              miembro.
            </div>
          </>
        )}
        <div className={"fields " + (user.id ? "" : "single")}>
          {forms[op][1].split(" ").map((field) => {
            const k = field.replace("?", ""),
              optional = k !== field,
              selectedPlan =
                op === "subscribe"
                  ? list("plan").find(
                      (p) =>
                        String(p.id) ===
                        String(subscriptionPlan || base.plan || ""),
                    )
                  : undefined;
            if (
              op === "subscribe" &&
              k === "family_members" &&
              (!selectedPlan || Number(selectedPlan.family_limit || 1) <= 1)
            )
              return null;
            const related = [
                "member",
                "plan",
                "trainer",
                "class",
                "machine",
                "product",
              ].includes(k),
              choices = related
                ? list(k)
                : k === "type"
                  ? op === "stock"
                    ? ["Entrada", "Salida"]
                    : ["Ingreso", "Egreso"]
                  : opts[k];
            const type =
              k === "physical"
                ? "checkbox"
                : ["file", "photo"].includes(k)
                  ? "file"
                  : numbers.includes(k)
                    ? "number"
                    : ["expires", "acquired", "next"].includes(k)
                      ? "date"
                      : k === "date"
                        ? "datetime-local"
                        : ["email", "password"].includes(k)
                          ? k
                          : "text";
            const props = {
              name: k,
              required: !optional,
              defaultValue:
                type === "file"
                  ? undefined
                  : (base[k] ??
                    (["limit", "discount", "paid", "min", "cost"].includes(k)
                      ? 0
                      : k === "qty"
                        ? 1
                        : undefined)),
            };
            return (
              <label
                key={k}
                className={
                  ["details", "physical", "benefits"].includes(k) ? "wide" : ""
                }
              >
                {k === "name" && ["setup", "user", "login"].includes(op)
                  ? "Usuario"
                  : k === "file"
                    ? "Adjunto PDF"
                    : labels[k]}
                {choices ? (
                  <select
                    {...props}
                    onChange={
                      k === "plan"
                        ? (e) => setSubscriptionPlan(e.target.value)
                        : undefined
                    }
                  >
                    <option value="">
                      {related && !choices.length
                        ? "Sin registros disponibles"
                        : "Seleccionar"}
                    </option>
                    {choices.map((a: any) => (
                      <option key={a.id || a} value={a.id || a}>
                        {a.name || a}
                        {k === "plan" || k === "product"
                          ? " · " + money(a.price)
                          : k === "member" && a.doc
                            ? " · " + a.doc
                            : k === "class"
                              ? " · " + date(a.date)
                              : ""}
                      </option>
                    ))}
                  </select>
                ) : ["details", "notes", "benefits", "family_members"].includes(
                    k,
                  ) ? (
                  <textarea {...props} />
                ) : (
                  <input
                    {...props}
                    type={type}
                    min={type === "number" ? 0 : undefined}
                    step={k === "kg" ? "0.1" : undefined}
                    accept={
                      k === "file"
                        ? "application/pdf"
                        : k === "photo"
                          ? "image/png,image/jpeg,image/webp"
                          : undefined
                    }
                    placeholder={
                      k === "password" && op !== "login"
                        ? "Mínimo 10 caracteres"
                        : undefined
                    }
                  />
                )}
              </label>
            );
          })}
        </div>
        {op === "subscribe" && (
          <div className="selection-summary">
            <div>
              <small>Resumen del plan</small>
              <strong>
                {list("plan").find(
                  (p) =>
                    String(p.id) ===
                    String(subscriptionPlan || base.plan || ""),
                )?.name || "Selecciona un plan para continuar"}
              </strong>
            </div>
            <div className="summary-price">
              <small>Precio del plan</small>
              <strong>
                {(() => {
                  const p = list("plan").find(
                    (x) =>
                      String(x.id) ===
                      String(subscriptionPlan || base.plan || ""),
                  );
                  return p ? money(p.price) : "—";
                })()}
              </strong>
            </div>
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <div className="actions">
          {user.id && (
            <button type="button" className="btn" onClick={() => show()}>
              Cancelar
            </button>
          )}
          <button className="btn primary" disabled={busy}>
            {busy ? "Guardando…" : edit ? "Guardar cambios" : forms[op][0]}
            <I.ArrowRight />
          </button>
        </div>
      </form>
    );
  }
  function metrics(stats: [string, any, string, I.LucideIcon][]) {
    return (
      <div className="metrics">
        {stats.map(([k, value, note, Icon]) => (
          <div key={k} className="panel stat">
            <div className="row">
              <span>{k}</span>
              <i>
                <Icon />
              </i>
            </div>
            <strong>{value}</strong>
            <small>{note}</small>
          </div>
        ))}
      </div>
    );
  }
  function dashboard() {
    const prev = today
      ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1))
          .toISOString()
          .slice(0, 7)
      : "";
    const delta =
      income(current) - income(payments.filter((x) => x.at.startsWith(prev)));
    const visits = entries.filter((x) =>
      period === "Hoy"
        ? x.at.startsWith(today)
        : period === "Este mes"
          ? x.at.startsWith(month)
          : Date.parse(today) - Date.parse(x.at.slice(0, 10)) < 7 * 86400000,
    );
    const hours = Array.from({ length: 12 }, (_, i) => ({
      label: String(2 * i).padStart(2, "0") + ":00",
      count: visits.filter((x) => Math.floor(+x.at.slice(11, 13) / 2) === i)
        .length,
    }));
    return (
      <>
        {metrics([
          [
            "Miembros activos",
            active.length,
            "Altas del mes · " +
              members.filter((x) => x.at.startsWith(month)).length,
            I.Users,
          ],
          [
            "Ingresos del mes",
            money(income(current)),
            (delta > 0 ? "+" : "") + money(delta) + " vs. mes anterior",
            I.Wallet,
          ],
          ["Por vencer", due.length, "Próximos 7 días", I.CalendarClock],
          [
            "Personas dentro",
            <>
              {inside.length}
              <em> / {gym.capacity}</em>
            </>,
            pct + " % del aforo",
            I.UserCheck,
          ],
        ])}
        <div className="charts">
          <section className="panel">
            <div className="row">
              <h2>Afluencia por horario</h2>
              <select value={period} onChange={(e) => P(e.target.value)}>
                {["Hoy", "Últimos 7 días", "Este mes"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>
            <small>
              <b className="dot" />{" "}
              {visits.length === 1
                ? "1 entrada registrada"
                : visits.length + " entradas registradas"}
            </small>
            <div className="graph">
              <ResponsiveContainer>
                <BarChart data={hours}>
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--line)"
                    strokeDasharray="4 5"
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tickMargin={10}
                    minTickGap={6}
                  />
                  <YAxis
                    allowDecimals={false}
                    width={28}
                    axisLine={false}
                    tickLine={false}
                    domain={[0, (v: number) => Math.max(4, v)]}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--hover)" }}
                    contentStyle={{
                      background: "var(--panel)",
                      border: "1px solid var(--line)",
                      borderRadius: 10,
                    }}
                  />
                  <Bar
                    name="Entradas"
                    dataKey="count"
                    fill="var(--green)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel">
            <h2>Ocupación actual</h2>
            <div
              className="ring"
              style={{
                background:
                  "conic-gradient(var(--green) " + pct + "%,var(--line) 0)",
              }}
            >
              <div>
                <strong>{pct}%</strong>
                <small>Ocupación</small>
              </div>
            </div>
            <div className="row">
              <small>
                <b className="dot" /> Dentro <b>{inside.length}</b>
              </small>
              <small>
                <b className="dot gray" /> Libres{" "}
                <b>{Math.max(0, gym.capacity - inside.length)}</b>
              </small>
            </div>
          </section>
        </div>
        <section className="panel recent">
          <div className="row">
            <h2>Últimos accesos</h2>
            <button className="text" onClick={() => go("access")}>
              Ver todos <I.ArrowUpRight />
            </button>
          </div>
          <Table
            compact
            rows={access.slice(0, 5)}
            cols="name at status reason"
            empty="Aún no se han registrado accesos"
          />
        </section>
      </>
    );
  }

  const joined = (k: string): Row[] =>
    list(k).map((x) => ({
      ...x,
      member: get("member", x.member).name,
      trainer: get("trainer", x.trainer).name,
    }));
  const actions: Row = {
    home: "member",
    member: desk ? "member" : "",
    plan: "subscribe",
    promo: "promo",
    shift: shift ? "movement" : "open",
    sale: "sale",
    product: "stock",
    machine: "machine",
    trainer: admin ? "trainer" : "",
    routine: "routine",
    progress: "progress",
    class: "reserve",
    user: "user",
    settings: "settings",
  };
  const action = actions[page];
  const secondary: Row = {
    plan: admin ? "plan" : "",
    promo: admin ? "promo" : "",
    shift: shift ? "close" : "",
    product: admin ? "product" : "",
    machine: "service",
    class: sport ? "class" : "",
  };
  function content() {
    const edit = (x: Row) => btn(page, "Editar", x);
    const table = (rows: Row[], cols: string, actions?: any) => (
      <Table key={cols} {...{ rows, cols, actions }} />
    );
    const print = (x: Row) => (
      <button
        title="Comprobante"
        className="btn"
        onClick={() => {
          H(x);
          show("receipt");
        }}
      >
        <I.Receipt />
      </button>
    );
    switch (page) {
      case "home":
        return dashboard();
      case "member":
        return table(
          members.map((x) => ({
            ...x,
            trainer: get("trainer", x.trainer).name,
          })),
          desk ? "name doc phone plan end status" : "name trainer status",
          (x: Row) => btn("profile", "Ver perfil", get("member", x.id)),
        );
      case "plan":
        return (
          <>
            <div className="plans">
              {list("plan").map((p) => (
                <section className="panel" key={p.id}>
                  <div className="row">
                    <h2>{p.name}</h2>
                    {admin && edit(p)}
                  </div>
                  <strong>{money(p.price)}</strong>
                  <p>
                    {p.days} días · {p.limit || "Sin límite de"} visitas ·{" "}
                    {p.family_limit > 1
                      ? `Hasta ${p.family_limit} integrantes`
                      : "Individual"}
                  </p>
                  <p>{p.benefits}</p>
                </section>
              ))}
            </div>
            <h2>Historial de membresías</h2>
            {table(
              joined("sub").map((x) => ({
                ...x,
                balance: x.price - x.paid,
                status: x.cancel
                  ? "Cancelada"
                  : x.freeze
                    ? "Congelada"
                    : x.active
                      ? "Activa"
                      : x.start > today
                        ? "Programada"
                        : "Vencida",
              })),
              "member name start end balance status",
              (x: Row) =>
                btn(
                  "profile",
                  "Ver perfil",
                  get("member", get("sub", x.id).member),
                ),
            )}
          </>
        );
      case "promo":
        return table(
          list("promo"),
          "name code discount_kind discount_value max uses expires",
          edit,
        );
      case "access":
        return (
          <>
            <section className="panel scan">
              <div className="row">
                <h2>
                  <I.ScanLine /> Registro de acceso
                </h2>
                <span className="pill">
                  {desk ? inside.length + " dentro" : "Autoservicio"}
                </span>
              </div>
              <form
                className="tools"
                onSubmit={(e) => {
                  e.preventDefault();
                  run("access", { doc: key, exit });
                }}
              >
                <select
                  value={exit ? "Salida" : "Entrada"}
                  onChange={(e) => {
                    X(e.target.value === "Salida");
                    scan.current?.focus();
                  }}
                >
                  <option>Entrada</option>
                  <option>Salida</option>
                </select>
                <input
                  required
                  autoFocus
                  ref={scan}
                  value={key}
                  onChange={(e) => K(e.target.value)}
                  placeholder="Documento o código del lector"
                />
                <button disabled={busy} className="btn primary">
                  Registrar {exit ? "salida" : "entrada"} <I.CornerDownLeft />
                </button>
              </form>
            </section>
            {inside.length > 0 && (
              <>
                <h2>Dentro del gimnasio</h2>
                {table(inside, "name doc plan")}
              </>
            )}
            {desk && table(access, "at name status reason")}
          </>
        );
      case "shift": {
        const a = payments.filter((x) => x.shift === shift?.id);
        return (
          <>
            {shift ? (
              metrics([
                ["Fondo inicial", money(shift.opening), shift.name, I.Wallet],
                [
                  "Ingresos",
                  money(income(a)),
                  "Todos los medios",
                  I.ArrowUpRight,
                ],
                [
                  "Egresos",
                  money(-sum(a.filter((x) => x.amount < 0))),
                  "Turno actual",
                  I.ArrowDownRight,
                ],
                [
                  "Efectivo esperado",
                  money(
                    shift.opening +
                      sum(a.filter((x) => x.method === "Efectivo")),
                  ),
                  "Incluye fondo inicial",
                  I.Banknote,
                ],
              ])
            ) : (
              <section className="panel">Caja cerrada</section>
            )}
            <h2>Movimientos</h2>
            {table(payments, "at name amount method category operator", print)}
            <h2>Historial de turnos</h2>
            {table(
              list("shift").map((x) => ({
                ...x,
                diff: x.closed ? x.actual - x.expected : null,
              })),
              "at name opening closed expected actual diff",
            )}
          </>
        );
      }
      case "sale":
        return table(
          payments.filter((x) => x.category === "Ventas"),
          "at name qty amount method operator",
          print,
        );
      case "product":
        return (
          <>
            {table(
              list("product"),
              "name supplier qty min cost price expires",
              admin ? edit : null,
            )}
            <h2>Movimientos de inventario</h2>
            {table(list("stock"), "at name qty reason")}
          </>
        );
      case "machine":
        return (
          <>
            {table(
              list("machine"),
              "name location acquired cost state next",
              edit,
            )}
            <h2>Mantenimientos</h2>
            {table(list("service"), "at name details cost")}
          </>
        );
      case "trainer":
        return table(
          list("trainer"),
          "name phone hours specialty",
          admin ? edit : null,
        );
      case "routine":
        return table(joined("routine"), "at member name details");
      case "progress":
        return table(joined("progress"), "at member kg details", (x: Row) =>
          btn(
            "profile",
            "Ver evolución",
            get("member", get("progress", x.id).member),
          ),
        );
      case "class":
        return (
          <>
            {table(
              joined("class").map((x) => ({
                ...x,
                occupancy: list("reserve").filter(
                  (a) => !a.cancelled && a.class === x.id,
                ).length,
              })),
              "name date trainer occupancy capacity",
            )}
            <h2>Reservas vigentes</h2>
            {table(
              joined("reserve").filter((x) => !x.cancelled),
              "name date member",
            )}
          </>
        );
      case "user":
        return table(
          list("user").map((x) => ({
            ...x,
            status: x.disabled ? "Deshabilitado" : "Activo",
            physical: x.physical ? "Sí" : "No",
          })),
          "name role physical status",
          (x: Row) =>
            x.id !== user.id && (
              <button
                className="btn"
                onClick={() => run("toggle", { id: x.id })}
              >
                {x.disabled ? "Habilitar" : "Deshabilitar"}
              </button>
            ),
        );
      case "audit":
        return table(list("audit"), "at actor name target");
      case "finance":
      case "report": {
        const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
        for (const x of entries)
          if (x.at.startsWith(month))
            heat[(new Date(x.at.slice(0, 10)).getUTCDay() + 6) % 7][
              +x.at.slice(11, 13)
            ]++;
        const peak = Math.max(1, ...heat.flat());
        const byPlan = [
          ...new Set(
            current
              .filter((x) => x.category === "Membresías")
              .map((x) => x.name),
          ),
        ].map((name) => ({
          name,
          value: sum(
            current.filter(
              (x) => x.name === name && x.category === "Membresías",
            ),
          ),
        }));
        return (
          <>
            {metrics([
              [
                "Membresías",
                money(sum(current.filter((x) => x.category === "Membresías"))),
                "Este mes",
                I.CreditCard,
              ],
              [
                "Ventas",
                money(sum(current.filter((x) => x.category === "Ventas"))),
                "Este mes",
                I.ShoppingBag,
              ],
              [
                "Gastos",
                money(-sum(current.filter((x) => x.amount < 0))),
                "Este mes",
                I.ArrowDownRight,
              ],
              [
                "Flujo neto",
                money(sum(current)),
                "Incluye otros ingresos",
                I.Wallet,
              ],
            ])}
            {page === "finance" ? (
              table(payments, "at name category amount method", print)
            ) : (
              <>
                <h2>Ingresos por plan del mes</h2>
                {table(byPlan, "name value")}
                <h2>Próximos vencimientos</h2>
                {table(due, "name phone plan end")}
                <section className="panel">
                  <h2>Afluencia del mes por día y hora</h2>
                  <div
                    className="grid gap-1 mt-4 text-xs"
                    style={{ gridTemplateColumns: "40px repeat(24,1fr)" }}
                  >
                    <div />
                    {heat[0].map((_, i) => (
                      <span key={i}>{i}</span>
                    ))}
                    {heat.map((line, i) => (
                      <React.Fragment key={i}>
                        <b>
                          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"][i]}
                        </b>
                        {line.map((v, j) => (
                          <div
                            key={j}
                            title={j + " h · " + v + " entradas"}
                            style={{
                              background: v ? "var(--green)" : "var(--hover)",
                              opacity: v ? 0.24 + (0.76 * v) / peak : 1,
                              height: 22,
                              borderRadius: 4,
                            }}
                          />
                        ))}
                      </React.Fragment>
                    ))}
                  </div>
                </section>
                <h2>Miembros activos sin visitas en 14 días</h2>
                {table(
                  active.filter(
                    (m) =>
                      Date.parse(today) -
                        Date.parse(
                          (
                            entries.find((a) => a.member === m.id)?.at || m.at
                          ).slice(0, 10),
                        ) >=
                      14 * 86400000,
                  ),
                  "name phone end",
                )}
                <h2>Asistencia mensual</h2>
                {table(
                  members.map((m) => ({
                    ...m,
                    count: entries.filter(
                      (x) => x.member === m.id && x.at.startsWith(month),
                    ).length,
                  })),
                  "name plan count",
                )}
              </>
            )}
          </>
        );
      }
      case "settings":
        return (
          <>
            <section className="panel">
              <h2>{gym.name}</h2>
              <p>Capacidad de {gym.capacity} personas · COP · Base local</p>
              <label>
                <input
                  type="checkbox"
                  checked={reduce}
                  onChange={() => {
                    localStorage.reduce = reduce ? "0" : "1";
                    R(!reduce);
                  }}
                />{" "}
                Reducir animaciones
              </label>
            </section>
            <section className="panel">
              <h2>Copias de seguridad</h2>
              <p>
                PowerGym guarda una copia local al primer inicio del día. Las
                copias incluyen datos personales.
              </p>
              <button
                className="btn"
                disabled={!native || busy}
                onClick={() => run("backup")}
              >
                <I.DatabaseBackup /> Crear copia local
              </button>
            </section>
          </>
        );
    }
  }
  function profile() {
    const m = members.find((x) => x.id === item.id) || {},
      own = (k: string) => list(k).filter((x) => x.member === m.id);
    return (
      <div className="stack">
        <div className="row">
          <div className="flex items-center gap-4">
            {media.photo ? (
              <img className="avatar" src={media.photo} />
            ) : (
              <I.CircleUserRound size={52} />
            )}
            <div>
              <h2>{m.name}</h2>
              <small>
                #{m.id} · {m.status} · {m.plan}
              </small>
            </div>
          </div>
          {desk && btn("member", "Editar", m)}
        </div>
        <div className="fields">
          {["doc", "phone", "email", "emergency", "notes", "at", "trainer"].map(
            (k) =>
              m[k] ? (
                <div key={k}>
                  <small>{labels[k]}</small>
                  <div>
                    {k === "at"
                      ? date(m.at)
                      : k === "trainer"
                        ? get("trainer", m.trainer).name
                        : m[k]}
                  </div>
                </div>
              ) : null,
          )}
          {media.file && (
            <a download="adjunto.pdf" href={media.file}>
              Descargar PDF
            </a>
          )}
        </div>
        {desk && (
          <>
            <div className="row">
              <h2>Membresías</h2>
              {btn("subscribe", "Asignar o renovar", { member: m.id })}
            </div>
            {own("sub").map((a) => (
              <div key={a.id} className="panel">
                <b>{a.name}</b> · {date(a.start)} — {date(a.end)} · {a.used}{" "}
                visitas{" "}
                {a.members?.length > 1
                  ? `· ${a.members.length} integrantes`
                  : ""}
                <p>
                  Saldo {money(a.price - a.paid)}{" "}
                  {a.cancel ? " · Cancelada · " + a.cancel : ""}
                </p>
                {!a.cancel && (
                  <div className="flex gap-2">
                    {a.price > a.paid && btn("pay", "Abonar", a)}
                    {(a.active || a.freeze) && (
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() => run("freeze", a)}
                      >
                        {a.freeze ? "Reactivar" : "Congelar"}
                      </button>
                    )}
                    {btn("cancel", "Cancelar plan", a)}
                  </div>
                )}
              </div>
            ))}
            <h2>Pagos</h2>
            <Table compact rows={own("payment")} cols="at name amount method" />
            <h2>Asistencia</h2>
            <Table compact rows={own("access")} cols="at status reason" />
          </>
        )}
        {sport && (
          <>
            <h2>Rutinas</h2>
            <Table compact rows={own("routine")} cols="name details" />
          </>
        )}
        {user.physical && (
          <>
            <h2>Progreso físico</h2>
            {own("progress").length > 1 && (
              <div className="graph">
                <ResponsiveContainer>
                  <LineChart data={own("progress").reverse()}>
                    <XAxis dataKey="at" tickFormatter={date} />
                    <YAxis domain={["auto", "auto"]} />
                    <Line dataKey="kg" stroke="var(--green)" strokeWidth={3} />
                    <Tooltip />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            <Table compact rows={own("progress")} cols="at kg details" />
          </>
        )}
      </div>
    );
  }
  function dialog() {
    if (forms[modal]) return form(modal);
    switch (modal) {
      case "profile":
        return profile();
      case "search":
        return (
          <>
            <input
              autoFocus
              placeholder="Buscar módulos o miembros"
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
            {[
              ...allowed.map((k) => ({
                name: pages[k][0],
                doc: "",
                click: () => go(k),
              })),
              ...members.map((m) => ({
                name: m.name,
                doc: m.doc,
                click: () => show("profile", m),
              })),
            ]
              .filter((x) =>
                (x.name + " " + (x.doc || ""))
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .slice(0, 25)
              .map((x, i) => (
                <button className="option" key={i} onClick={x.click}>
                  {x.name} <small>{x.doc}</small>
                </button>
              ))}
          </>
        );
      case "alerts":
        return alerts.length ? (
          alerts.map((a, i) => <p key={i}>{a}</p>)
        ) : (
          <p>No hay alertas pendientes.</p>
        );
      case "result":
        return (
          <div className="center">
            {item.status === "Denegado" ? (
              <I.XCircle className="error" size={60} />
            ) : (
              <I.CheckCircle2 size={60} />
            )}
            <h1>
              {item.status === "Denegado"
                ? "Acceso denegado"
                : item.status === "Entrada"
                  ? "Acceso permitido"
                  : "Salida registrada"}
            </h1>
            <h2>{item.name}</h2>
            <p>{item.reason}</p>
          </div>
        );
      case "receipt":
        return (
          <div className="receipt">
            <h2>
              {gym.name} · #{receipt.id}
            </h2>
            <p>
              {date(receipt.at)} · {receipt.operator}
            </p>
            <p>{get("member", receipt.member).name}</p>
            <div className="row">
              {receipt.name} {receipt.qty && " × " + receipt.qty}
              <b>{money(receipt.amount)}</b>
            </div>
            <p>
              {receipt.method} · {receipt.category}
            </p>
            <button className="btn primary" onClick={() => window.print()}>
              <I.Printer />
              Imprimir
            </button>
          </div>
        );
    }
  }
  const title: Row = {
    profile: "Perfil del miembro",
    search: "Búsqueda rápida",
    alerts: "Notificaciones",
    receipt: "Comprobante",
  };
  const login = snap.setup ? "setup" : "login";
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <div
        className={"app " + (light ? "light " : "") + (reduce ? "reduce" : "")}
      >
        <WindowBar />
        {!user.id ? (
          <main className="auth">
            <section>
              {brand}
              <div className="art">
                <svg viewBox="0 0 720 720">
                  {Array.from({ length: 86 }, (_, i) => (
                    <ellipse
                      key={i}
                      cx={360 + Math.sin(i / 22) * 95}
                      cy={370 + i * 0.65}
                      rx={330 - i * 1.7}
                      ry={130 + i * 0.44}
                      transform={"rotate(" + (-55 + i * 1.48) + " 360 360)"}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity={0.23 + i * 0.007}
                    />
                  ))}
                </svg>
              </div>
              <div className="authfoot">
                <I.Database /> Almacenamiento local <span>•</span>{" "}
                {native ? "Modo sin conexión" : "Vista temporal"}
              </div>
            </section>
            <article>
              {snap.setup === undefined ? (
                <div className="skeleton">{error || "Iniciando PowerGym…"}</div>
              ) : (
                <>
                  <i>
                    <I.ShieldCheck />
                  </i>
                  <h1>
                    {snap.setup
                      ? "Crea el administrador de PowerGym"
                      : "Bienvenido de nuevo"}
                  </h1>
                  <p>
                    {snap.setup
                      ? "Define el aforo y crea la primera cuenta de administrador."
                      : "Ingresa tus credenciales para continuar."}
                  </p>
                  {form(login)}
                </>
              )}
            </article>
          </main>
        ) : (
          <div className={"workspace " + (small ? "small" : "")}>
            <aside>
              {brand}
              <nav>
                {allowed.map((k, i) => {
                  const [name, Icon, group] = pages[k];
                  return (
                    <React.Fragment key={k}>
                      {group !== pages[allowed[i - 1]]?.[2] && <h4>{group}</h4>}
                      <button
                        className={page === k ? "selected" : ""}
                        title={name}
                        onClick={() => go(k)}
                      >
                        <Icon />
                        <span>{name}</span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </nav>
              <footer>
                <i>{user.name[0].toUpperCase()}</i>
                <div>
                  <b>{user.name}</b>
                  <small>{user.role}</small>
                </div>
                <button title="Cerrar sesión" onClick={() => run("logout")}>
                  <I.LogOut />
                </button>
              </footer>
            </aside>
            <main>
              <header>
                <button
                  title="Alternar barra lateral"
                  onClick={() => C(!small)}
                >
                  <I.PanelLeft />
                </button>
                <span>{gym.name}</span>
                <I.ChevronRight size={14} />
                <b>{pages[page][0]}</b>
                <button className="search" onClick={() => show("search")}>
                  <I.Search />
                  Buscar… <kbd>Ctrl K</kbd>
                </button>
                <button
                  title="Cambiar tema"
                  onClick={() => {
                    localStorage.theme = light ? "dark" : "light";
                    L(!light);
                  }}
                >
                  {light ? <I.Moon /> : <I.Sun />}
                </button>
                <button
                  className="relative"
                  title="Notificaciones"
                  onClick={() => show("alerts")}
                >
                  <I.Bell />
                  {!!alerts.length && <b className="dot" />}
                </button>
              </header>
              <motion.article
                key={page}
                initial={reduce ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
              >
                <div className="row heading">
                  <div>
                    <h1>{pages[page][0]}</h1>
                    <small className="capitalize">
                      {new Date().toLocaleDateString("es-CO", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </small>
                  </div>
                  <div className="flex gap-3">
                    {secondary[page] && btn(secondary[page])}
                    {action &&
                      btn(
                        action,
                        undefined,
                        {},
                        true,
                        page === "home" ? I.UserPlus : undefined,
                      )}
                  </div>
                </div>
                {content()}
              </motion.article>
            </main>
            <Dialog.Root
              open={!!modal}
              onOpenChange={(open) => {
                if (!open) show();
              }}
            >
              <Dialog.Overlay className="overlay" />
              <Dialog.Content
                aria-describedby={undefined}
                className={"modal " + (modal === "profile" ? "big" : "")}
              >
                <div className="row">
                  <Dialog.Title>
                    {title[modal] ||
                      (item.kind === modal
                        ? "Editar registro"
                        : forms[modal]?.[0])}
                  </Dialog.Title>
                  <Dialog.Close title="Cerrar">
                    <I.X />
                  </Dialog.Close>
                </div>
                {dialog()}
                {!forms[modal] && error && <p className="error">{error}</p>}
              </Dialog.Content>
            </Dialog.Root>
            {(toast || (error && !modal)) && (
              <div
                className="toast"
                onClick={() => {
                  E("");
                  N("");
                }}
              >
                {error || toast}
              </div>
            )}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
