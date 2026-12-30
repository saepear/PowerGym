import {
  can,
  Backups,
  SecurityDialog,
  PasswordForm,
  securityTitles,
} from "./Security";
import {
  Agenda,
  Evolution,
  Workout,
  RoutineEditor,
  measures,
  measured,
} from "./Sports";
import { Checkout } from "./Checkout";
import { GuidedForm } from "./GuidedForm";
import { AccessCard } from "./AccessCard";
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
  supplier_id: "Proveedor",
  lot: "Lote",
  number: "Lote de salida",
  available: "Vendibles",
  ticket: "Comprobante",
  id: "N.º",
  min: "Stock mínimo",
  expires: "Vencimiento",
  product: "Producto",
  qty: "Cantidad",
  hours: "Horario",
  specialty: "Especialidad",
  details: "Detalle",
  ...measures,
  measured: "Fecha de medición",
  duration: "Duración (min)",
  weeks: "Semanas (incluida la primera)",
  waiting: "En espera",
  author: "Asignada por",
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
  absent: "Días sin asistir",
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
    "name doc phone? email? emergency? trainer? code? notes? photo? file?",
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
  sale: ["Nueva venta", ""],
  refund: ["Devolver productos", ""],
  supplier: ["Nuevo proveedor", "name phone? email? notes?"],
  reverse: ["Revertir movimiento", "reason"],
  product: ["Nuevo producto", "name price cost min supplier_id? expires?"],
  stock: [
    "Ajustar existencias",
    "product type qty reason number lot? cost expires? supplier_id? method?",
  ],
  trainer: ["Nuevo entrenador", "name phone? hours? specialty?"],
  routine: ["Asignar rutina", ""],
  link: ["Vincular entrenador", "trainer physical?"],
  session: ["Sesión individual", "member name date duration weeks"],
  progress: [
    "Registrar medición",
    "member measured kg? height? fat? waist? hip? chest? arm? thigh? details?",
  ],
  class: ["Nueva clase", "name trainer? date capacity duration weeks"],
  reserve: ["Gestionar reserva", "class member"],
  machine: ["Nuevo equipo", "name location? acquired? cost state next?"],
  service: ["Registrar mantenimiento", "machine state cost next? details"],
  settings: ["Editar configuración", "capacity renew_days idle_days"],
  user: ["Nuevo usuario", "name password role trainer physical?"],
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
          "at date next acquired start end closed expires measured"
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
                  : [
                        "Congelada",
                        "Programada",
                        "En mantenimiento",
                        "En espera",
                      ].includes(a)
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
const QrScanner = React.lazy(() =>
  import("./scanner").then((m) => ({ default: m.QrScanner })),
);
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
    [cam, camera] = useState(false),
    [exit, X] = useState(false),
    [key, K] = useState(""),
    [query, Q] = useState(""),
    [recovery, setRecovery] = useState(false),
    [loginNote, setLoginNote] = useState(""),
    [pupil, selectPupil] = useState(0),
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
  const gym: Row = {
      renew_days: 7,
      idle_days: 14,
      ...(list("settings")[0] || {}),
      name: "PowerGym",
    },
    today = snap.today || "",
    month = today.slice(0, 7),
    shift = list("shift").find((x) => !x.closed);
  const belongs = (sub: Row, id: number) =>
    sub.member === id || sub.members?.includes(id);
  const subs = list("sub"),
    payments = list("payment"),
    members = list("member").map((m) => {
      const plans = subs.filter((x) => belongs(x, m.id) && !x.cancel);
      const a =
        plans.find((x) => x.active) || plans.find((x) => x.freeze) || plans[0];
      return {
        ...m,
        plan: a?.name,
        holder: a?.member,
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
        Date.parse(x.end) - Date.parse(today) < gym.renew_days * 86400000 &&
        !subs.some((a) => belongs(a, x.id) && !a.cancel && a.start > x.end),
    ),
    pct = Math.round((100 * inside.length) / (gym.capacity || 1));
  const idle = active
    .map(
      (m) =>
        ({
          ...m,
          absent: Math.floor(
            (Date.parse(today) -
              Date.parse(
                (entries.find((x) => x.member === m.id)?.at || m.at).slice(
                  0,
                  10,
                ),
              )) /
              86400000,
          ),
        }) as Row,
    )
    .filter((m) => m.absent >= gym.idle_days)
    .sort((a, b) => b.absent - a.absent);
  const notices = desk
    ? [
        ...due
          .sort((a, b) => a.end.localeCompare(b.end))
          .map((m) => ({
            member: m,
            text: m.end === today ? "Vence hoy" : "Vence el " + date(m.end),
            icon: I.CalendarClock,
          })),
        ...idle.map((m) => ({
          member: m,
          text: m.absent + " días sin asistir",
          icon: I.UserRoundClock,
        })),
      ]
    : [];
  const alerts = [
    ...list("product")
      .filter((x) => x.available <= x.min)
      .map((x) => x.name + " · Stock bajo (" + x.available + ")"),
    ...list("product")
      .filter((x) => x.qty > x.available)
      .map(
        (x) => x.name + " · " + (x.qty - x.available) + " unidades vencidas",
      ),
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
      if (op === "verify") {
        show("restore", res.verification);
        return;
      }
      if (op === "new_code") {
        show("secret", { token: res.result });
        res.result = null;
      }
      set(res);
      if (op === "new_code") return;
      if (!res.user) {
        setRecovery(false);
        setLoginNote(
          res.recovered
            ? "Contraseña actualizada. Inicia sesión con tu nueva contraseña."
            : res.restored
              ? "Copia restaurada. Inicia sesión con tus credenciales actuales."
              : "",
        );
        selectPupil(0);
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
      else if (op === "issue_qr" || op === "revoke_qr")
        show("card", { id: v.member });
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
      } else if (op === "routine") {
        show(
          "workout",
          res.data.routine.find((x: Row) => x.id === res.target),
        );
      } else if (op !== "read") {
        if (op === "progress") selectPupil(v.member);
        show();
        const pay = res.data.payment?.[0];
        if (
          ["sale", "refund", "reverse"].includes(op) ||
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
    if (page !== "access" || !user.id) camera(false);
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
  ) =>
    !can(user, action) ? null : (
      <button
        className={"btn " + (primary ? "primary" : "")}
        onClick={() => show(action, data)}
      >
        {Icon ? <Icon /> : primary ? <I.Plus /> : null}
        {label || forms[action][0]}
      </button>
    );
  function form(op: string) {
    const base =
      op === "settings"
        ? gym
        : op === "class" && !admin
          ? { ...item, trainer: user.trainer }
          : op === "progress"
            ? { member: pupil, ...item }
            : item;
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
        } else if (x !== "" || !(k in measures))
          v[k] = numbers.includes(k) ? Number(x) : x;
      }
      if (
        op === "product" &&
        base.supplier &&
        !base.supplier_id &&
        !v.supplier_id
      ) {
        delete v.supplier_id;
        v.supplier = base.supplier;
      }
      if (op === "reserve")
        v.cancel = list("reserve").some(
          (r) => r.class === v.class && r.member === v.member && !r.cancelled,
        );
      if (op === "session") v.trainer = base.trainer;
      v.physical = v.physical === "on";
      run(op, v);
    }
    const numbers =
      "duration weeks height fat waist hip chest arm thigh supplier_id number price days limit family_limit discount paid amount opening actual cost min qty kg capacity renew_days idle_days member plan trainer product machine class value max".split(
        " ",
      );
    if (user.id)
      return (
        <GuidedForm
          key={op}
          op={op}
          base={base}
          fields={forms[op][1]}
          labels={labels}
          options={opts}
          numbers={numbers}
          list={list}
          shift={shift}
          today={today}
          error={error}
          clear={() => E("")}
          busy={busy}
          submit={submit}
          close={() => show()}
        />
      );
    return (
      <form key={op} onSubmit={submit}>
        <div className="fields single">
          {forms[op][1].split(" ").map((k) => (
            <label key={k}>
              {k === "name" ? "Usuario" : labels[k]}
              <input
                required
                name={k}
                type={
                  k === "capacity"
                    ? "number"
                    : k === "password"
                      ? "password"
                      : "text"
                }
                min={k === "capacity" ? 1 : undefined}
                placeholder={
                  k === "password" && op === "setup"
                    ? "Mínimo 10 caracteres"
                    : undefined
                }
              />
            </label>
          ))}
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="btn primary" disabled={busy}>
            {busy ? "Espera…" : forms[op][0]}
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
    const revenue = (a: Row[]) =>
      sum(
        a.filter((x) => ["Ventas", "Membresías", "Otros"].includes(x.category)),
      );
    const delta =
      revenue(current) - revenue(payments.filter((x) => x.at.startsWith(prev)));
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
            money(revenue(current)),
            (delta > 0 ? "+" : "") + money(delta) + " vs. mes anterior",
            I.Wallet,
          ],
          [
            "Por vencer",
            due.length,
            gym.renew_days === 1
              ? "Hoy"
              : "Próximos " + gym.renew_days + " días",
            I.CalendarClock,
          ],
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
    if (user.role === "Entrenador" && !user.trainer)
      return (
        <section className="panel">
          Tu cuenta necesita una ficha de entrenador. El administrador puede
          vincularla en Usuarios y roles.
        </section>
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
            {can(user, "access") ? (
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
                <button
                  className="btn"
                  type="button"
                  aria-pressed={cam}
                  onClick={() => camera(!cam)}
                >
                  {cam ? <I.CameraOff /> : <I.Camera />}
                  {cam ? "Detener cámara" : "Activar cámara"}
                </button>
                {cam && (
                  <div className="camera">
                    <React.Suspense
                      fallback={<small>Preparando cámara…</small>}
                    >
                      <QrScanner
                        paused={busy || !!modal}
                        onCode={(doc) => run("access", { doc, exit })}
                      />
                    </React.Suspense>
                    <small>
                      Acerca el carné de PowerGym para registrar la{" "}
                      {exit ? "salida" : "entrada"}.
                    </small>
                  </div>
                )}
              </section>
            ) : (
              <section className="panel">
                Tu cuenta permite consultar accesos. El registro está
                desactivado.
              </section>
            )}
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
            {table(
              payments,
              "at name amount method category operator",
              (x: Row) => (
                <div className="flex gap-2">
                  {print(x)}
                  {admin &&
                    ["Gastos", "Otros"].includes(x.category) &&
                    !x.reversal_of &&
                    (x.reversed ? (
                      <small>Revertido</small>
                    ) : (
                      btn("reverse", "Revertir", x)
                    ))}
                </div>
              ),
            )}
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
      case "sale": {
        const sales = payments.filter((x) => x.category === "Ventas"),
          monthly = current.filter((x) => x.category === "Ventas");
        return (
          <>
            {metrics([
              [
                "Ventas brutas",
                money(income(monthly)),
                "Este mes",
                I.ShoppingBag,
              ],
              [
                "Devoluciones",
                money(-sum(monthly.filter((x) => x.refund_of))),
                "Este mes",
                I.Undo2,
              ],
              ["Ventas netas", money(sum(monthly)), "Este mes", I.Wallet],
              ["Unidades netas", sum(monthly, "qty"), "Este mes", I.Package],
            ])}
            <h2>Comprobantes de venta y devolución</h2>
            {table(
              sales.map((x) => ({
                ...x,
                name:
                  x.lines && !x.refund_of
                    ? [...new Set(x.lines.map((l: Row) => l.name))].join(", ")
                    : x.name,
              })),
              "id at name qty amount method",
              (x: Row) => (
                <div className="flex gap-2">
                  {print(x)}
                  {!x.refund_of &&
                    x.lines &&
                    (x.lines.some((l: Row) => l.qty > l.returned) ? (
                      btn("refund", "Devolver", x)
                    ) : (
                      <small>Devuelto</small>
                    ))}
                </div>
              ),
            )}
          </>
        );
      }
      case "product": {
        const products = list("product");
        return (
          <>
            {table(
              products.map((p) => ({
                ...p,
                supplier: get("supplier", p.supplier_id).name || p.supplier,
              })),
              "name supplier qty available min cost price",
              admin ? edit : null,
            )}
            <h2>Lotes con existencias</h2>
            {table(
              products.flatMap((p) =>
                p.lots.map((b: Row) => ({
                  ...b,
                  name: p.name,
                  status:
                    b.expires && b.expires < today ? "Vencido" : "Disponible",
                })),
              ),
              "name lot supplier qty cost expires status",
            )}
            <div className="row">
              <h2>Proveedores</h2>
              {admin && btn("supplier")}
            </div>
            {table(
              list("supplier"),
              "name phone email notes",
              admin ? (x: Row) => btn("supplier", "Editar", x) : null,
            )}
            <h2>Movimientos de inventario</h2>
            {table(list("stock"), "at name lot qty cost reason ticket")}
          </>
        );
      }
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
        return (
          <>
            <Agenda
              list={list}
              members={members}
              show={show}
              today={today}
              permitted={(op) => can(user, op)}
              physical={user.physical}
            />
            {admin && (
              <>
                <h2>Equipo deportivo</h2>
                {table(list("trainer"), "name phone hours specialty", edit)}
              </>
            )}
          </>
        );
      case "routine":
        return table(
          joined("routine").map((x) => ({
            ...x,
            details: x.exercises
              ? x.exercises.length +
                " ejercicios · " +
                new Set(x.exercises.map((e: Row) => e.weekday)).size +
                " días"
              : "Texto libre",
          })),
          "at member name details author",
          (x: Row) => btn("workout", "Ver rutina", get("routine", x.id)),
        );
      case "progress": {
        const selected = members.find((m) => m.id === pupil);
        const records = list("progress")
          .filter((x) => !selected || x.member === selected.id)
          .map((x) => ({
            ...x,
            measured: measured(x),
            at: measured(x),
            member: get("member", x.member).name,
          }))
          .sort((a, b) => b.measured.localeCompare(a.measured));
        return (
          <>
            <label className="student-filter">
              Historial del alumno
              <select
                value={selected?.id || ""}
                onChange={(e) => selectPupil(+e.target.value)}
              >
                <option value="">Todos los alumnos</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · #{m.id}
                  </option>
                ))}
              </select>
            </label>
            {selected && <Evolution records={records} />}
            <Table
              key={"measure" + pupil}
              rows={records}
              cols={
                (selected ? "" : "member ") +
                "measured kg height fat waist hip chest arm thigh details"
              }
              actions={
                selected
                  ? undefined
                  : (x: Row) => (
                      <button
                        className="btn"
                        onClick={() =>
                          selectPupil(get("progress", x.id).member)
                        }
                      >
                        Ver evolución
                      </button>
                    )
              }
            />
          </>
        );
      }
      case "class":
        return (
          <>
            {table(
              joined("class")
                .filter((x) => !x.cancelled)
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((x) => ({ ...x, duration: x.duration || 60 })),
              "name date trainer duration occupancy capacity waiting",
              sport && can(user, "class")
                ? (x: Row) =>
                    btn("cancel_event", "Cancelar sesión", {
                      ...x,
                      event: "class",
                    })
                : null,
            )}
            <h2>Reservas y lista de espera</h2>
            {table(
              joined("reserve")
                .filter((x) => !x.cancelled)
                .map((x) => ({
                  ...x,
                  status: x.waiting ? "En espera" : "Confirmada",
                })),
              "name date member status",
            )}
          </>
        );
      case "user":
        return table(
          list("user").map((x) => ({
            ...x,
            trainer: get("trainer", x.trainer).name,
            status: x.disabled ? "Deshabilitado" : "Activo",
            physical:
              x.physical && ["Administrador", "Entrenador"].includes(x.role)
                ? "Sí"
                : "No",
          })),
          "name role trainer physical status",
          (x: Row) =>
            x.id !== user.id && (
              <div className="flex gap-2">
                {["Entrenador", "Recepción"].includes(x.role) &&
                  btn("permissions", "Permisos", get("user", x.id))}
                {btn("reset_password", "Restablecer", get("user", x.id))}
                {x.role === "Entrenador" &&
                  btn(
                    "link",
                    x.trainer ? "Editar vínculo" : "Vincular",
                    get("user", x.id),
                  )}
                <button
                  className="btn"
                  onClick={() => run("toggle", { id: x.id })}
                >
                  {x.disabled ? "Habilitar" : "Deshabilitar"}
                </button>
              </div>
            ),
        );
      case "audit":
        return table(list("audit"), "at actor name target", (x: Row) =>
          btn("journal", "Ver detalle", x),
        );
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
              ["Ventas", money(snap.finance.sales), "Este mes", I.ShoppingBag],
              [
                "Gastos",
                money(snap.finance.expenses),
                "Este mes",
                I.ArrowDownRight,
              ],
              [
                "Flujo neto",
                money(snap.finance.flow),
                "Incluye compras y otros ingresos",
                I.Wallet,
              ],
            ])}
            <section className="panel forecast">
              <h2>Rentabilidad estimada del mes</h2>
              <div className="selection-summary">
                <div>
                  <small>Compras de inventario</small>
                  <strong>{money(snap.finance.purchases)}</strong>
                </div>
                <div>
                  <small>Costo de ventas</small>
                  <strong>{money(snap.finance.costs)}</strong>
                </div>
                <div>
                  <small>Margen de productos</small>
                  <strong>{money(snap.finance.margin)}</strong>
                </div>
                <div>
                  <small>Otros ingresos netos</small>
                  <strong>{money(snap.finance.other)}</strong>
                </div>
                <div>
                  <small>Utilidad estimada</small>
                  <strong className={snap.finance.profit < 0 ? "error" : ""}>
                    {money(snap.finance.profit)}
                  </strong>
                </div>
              </div>
              <p>
                Margen de productos + membresías cobradas + otros ingresos −
                gastos. Las compras afectan el flujo de caja y su costo se
                reconoce al vender.
              </p>
              {!!snap.finance.unknown && (
                <p className="error">
                  {snap.finance.unknown} ventas sin costo histórico. La
                  estimación es incompleta.
                </p>
              )}
            </section>
            {page === "finance" ? (
              table(payments, "at name category amount method", print)
            ) : (
              <>
                {snap.forecast && (
                  <section className="panel forecast">
                    <h2>
                      <I.CalendarRange />
                      Renovaciones en los próximos 30 días
                    </h2>
                    <div className="selection-summary">
                      <div>
                        <small>Contratos por vencer</small>
                        <strong>{snap.forecast.upcoming}</strong>
                      </div>
                      <div>
                        <small>Ya renovados</small>
                        <strong>{snap.forecast.scheduled}</strong>
                      </div>
                      <div>
                        <small>Renovaciones estimadas en total</small>
                        <strong>
                          {snap.forecast.estimate ?? "Falta historial"}
                        </strong>
                      </div>
                    </div>
                    <p>
                      {snap.forecast.observed < 10
                        ? "Se necesitan 10 vencimientos con seguimiento completo. Hay " +
                          snap.forecast.observed +
                          "."
                        : snap.forecast.renewed +
                          " de " +
                          snap.forecast.observed +
                          " contratos se renovaron en los 7 días siguientes al vencimiento. Aplicamos esa tasa a los pendientes y sumamos los ya renovados."}
                    </p>
                    <small>
                      Se toman 90 días de historial con una semana completa de
                      seguimiento. Cada plan familiar cuenta una vez. Se
                      excluyen cancelaciones y congelaciones.
                    </small>
                  </section>
                )}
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
                <h2>
                  Miembros activos sin visitas durante {gym.idle_days} días o
                  más
                </h2>
                {table(idle, "name phone absent end")}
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
              <p>
                La campana avisa de vencimientos durante los últimos{" "}
                {gym.renew_days} días de vigencia y de inactividad a partir de{" "}
                {gym.idle_days} días sin entradas. Los avisos son internos.
              </p>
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
            <Backups info={snap.backups} run={run} busy={busy} />
          </>
        );
    }
  }
  function profile() {
    const m = members.find((x) => x.id === item.id) || {},
      own = (k: string) =>
        list(k).filter((x) =>
          k === "sub" ? belongs(x, m.id) : x.member === m.id,
        );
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
          {desk && (
            <div className="flex gap-2">
              {btn("card", "Carné QR", { id: m.id }, false, I.QrCode)}
              {btn("member", "Editar", m)}
            </div>
          )}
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
                {a.members?.length > 1 && (
                  <p>
                    Familia ·{" "}
                    {a.members
                      .map((id: number) => get("member", id).name)
                      .join(", ")}
                  </p>
                )}
                <p>
                  {a.member === m.id
                    ? "Saldo " + money(a.price - a.paid)
                    : "Titular · " + get("member", a.member).name}{" "}
                  {a.cancel ? " · Cancelada · " + a.cancel : ""}
                </p>
                {a.member !== m.id && (
                  <button
                    className="btn"
                    onClick={() => show("profile", get("member", a.member))}
                  >
                    Ver titular
                  </button>
                )}
                {!a.cancel && a.member === m.id && (
                  <div className="flex gap-2">
                    {a.price > a.paid && btn("pay", "Abonar", a)}
                    {can(user, "freeze") && (a.active || a.freeze) && (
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
            <Table
              compact
              rows={own("routine")}
              cols="at name author"
              actions={(x: Row) => btn("workout", "Ver rutina", x)}
            />
          </>
        )}
        {user.physical && (
          <>
            <Evolution records={own("progress")} />
            <Table
              compact
              rows={own("progress").map((x) => ({
                ...x,
                measured: measured(x),
              }))}
              cols="measured kg height fat waist hip chest arm thigh details"
            />
          </>
        )}
      </div>
    );
  }
  function dialog() {
    if (securityTitles[modal])
      return (
        <SecurityDialog
          key={modal}
          op={modal}
          item={item}
          show={show}
          run={run}
          busy={busy}
          labels={labels}
        />
      );
    if (modal === "routine")
      return (
        <RoutineEditor
          base={item}
          members={members}
          history={list("routine")}
          run={run}
          busy={busy}
          close={() => show()}
          error={error}
        />
      );
    if (modal === "workout")
      return (
        <Workout
          permitted={can(user, "routine")}
          item={item}
          member={get("member", item.member)}
          show={show}
        />
      );
    if (modal === "cancel_event")
      return (
        <div className="stack">
          <p>
            {item.name} · {date(item.date)}
          </p>
          <p>
            Se cancelará solo esta sesión
            {item.event === "class"
              ? " junto con sus reservas y lista de espera"
              : ""}
            . El historial se conservará.
          </p>
          <div className="row">
            <button className="btn" onClick={() => show()}>
              Volver
            </button>
            <button
              className="btn danger"
              disabled={busy}
              onClick={() =>
                run("cancel_event", { event: item.event, id: item.id })
              }
            >
              Confirmar cancelación
            </button>
          </div>
        </div>
      );
    if (modal === "sale" || modal === "refund")
      return (
        <Checkout
          key={modal}
          source={modal === "refund" ? item : undefined}
          products={list("product")}
          members={members}
          methods={opts.method}
          open={!!shift}
          busy={busy}
          error={error}
          run={run}
          clear={() => E("")}
          close={() => show()}
        />
      );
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
      case "card": {
        const person = members.find((m) => m.id === item.id);
        return desk && person ? (
          <AccessCard
            key={person.qr || "empty"}
            member={{
              id: person.id,
              name: person.name,
              qr: person.qr,
              phone: person.phone,
              status: person.status,
              plan: person.plan,
            }}
            busy={busy}
            onBack={() => show("profile", person)}
            onChange={(op) => run(op, { member: person.id })}
          />
        ) : null;
      }
      case "alerts":
        return alerts.length || notices.length ? (
          <>
            {notices.map(({ member: m, text, icon: Icon }) => (
              <button
                key={m.id + text}
                className="notice"
                onClick={() => show("profile", m)}
              >
                <Icon />
                <span>
                  {m.name}
                  <small>
                    {m.plan} · {text}
                  </small>
                </span>
                <I.ChevronRight />
              </button>
            ))}
            {alerts.map((a, i) => (
              <p key={i}>{a}</p>
            ))}
          </>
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
            {receipt.supplier && <p>{receipt.supplier}</p>}
            {receipt.refund_of && (
              <p>
                {receipt.name} · {receipt.reason} ·{" "}
                {receipt.restock ? "Reintegrado" : "Descartado"}
              </p>
            )}
            {receipt.lines?.map((l: Row, i: number) => (
              <div className="row ticket-line" key={i}>
                <div>
                  {l.name} · {l.batch.lot}
                  <small>
                    {l.qty} × {money(l.price)}
                  </small>
                </div>
                <b>{money(l.qty * l.price * (receipt.refund_of ? -1 : 1))}</b>
              </div>
            ))}
            <div className="row">
              {receipt.lines ? "Total" : receipt.name}{" "}
              {!receipt.lines && receipt.qty && " × " + receipt.qty}
              <b>{money(receipt.amount)}</b>
            </div>
            {receipt.received != null && (
              <p>
                Recibido {money(receipt.received)} · Cambio{" "}
                {money(receipt.change)}
              </p>
            )}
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
    ...securityTitles,
    profile: "Perfil del miembro",
    workout: "Rutina semanal",
    cancel_event: "Cancelar sesión",
    card: "Carné de acceso",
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
                      ? recovery
                        ? "Restaurar PowerGym"
                        : "Crea el administrador de PowerGym"
                      : recovery
                        ? "Recuperar acceso"
                        : "Bienvenido de nuevo"}
                  </h1>
                  <p>
                    {snap.setup
                      ? recovery
                        ? "Usa una cuenta administradora de la copia. Se recuperarán los datos y las cuentas de esa fecha. Deberás volver a generar carnés y códigos de recuperación."
                        : "Define el aforo y crea la primera cuenta de administrador."
                      : recovery
                        ? "Usa el código generado en Seguridad de mi cuenta. Si no lo tienes, solicita ayuda a otro administrador."
                        : loginNote ||
                          "Ingresa tus credenciales para continuar."}
                  </p>
                  {recovery && snap.setup ? (
                    <form
                      className="security-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        run(
                          "initialize",
                          Object.fromEntries(new FormData(e.currentTarget)),
                        );
                      }}
                    >
                      <label>
                        Copia protegida
                        <select name="file">
                          {snap.archives.map((x: Row) => (
                            <option key={x.file}>{x.file}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Administrador
                        <input required name="name" />
                      </label>
                      <label>
                        Contraseña de la copia
                        <input required type="password" name="current" />
                      </label>
                      {error && <p className="error">{error}</p>}
                      <div className="actions">
                        <button
                          className="btn"
                          type="button"
                          onClick={() => {
                            setRecovery(false);
                            E("");
                          }}
                        >
                          Volver
                        </button>
                        <button disabled={busy} className="btn primary">
                          Restaurar
                        </button>
                      </div>
                    </form>
                  ) : recovery ? (
                    <>
                      <PasswordForm
                        op="recover"
                        run={run}
                        item={{}}
                        busy={busy}
                        close={() => {
                          E("");
                          setRecovery(false);
                        }}
                      />
                      {error && <p className="error">{error}</p>}
                    </>
                  ) : (
                    <>
                      {form(login)}
                      {snap.setup && !!snap.archives?.length && (
                        <button
                          className="text recover"
                          onClick={() => {
                            E("");
                            setRecovery(true);
                          }}
                        >
                          Restaurar una copia existente
                        </button>
                      )}
                      {!snap.setup && (
                        <button
                          className="text recover"
                          onClick={() => {
                            E("");
                            setRecovery(true);
                          }}
                        >
                          Olvidé mi contraseña
                        </button>
                      )}
                    </>
                  )}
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
                {user.role !== "Quiosco" && (
                  <button
                    title="Seguridad de mi cuenta"
                    onClick={() => show("account", user)}
                  >
                    <I.KeyRound />
                  </button>
                )}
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
                  {!!(alerts.length + notices.length) && <b className="dot" />}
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
                    {secondary[page] &&
                      (admin || user.trainer || user.role !== "Entrenador") &&
                      btn(secondary[page])}
                    {action &&
                      (user.role !== "Entrenador" || !!user.trainer) &&
                      btn(
                        action,
                        undefined,
                        {},
                        true,
                        page === "home" ? I.UserPlus : undefined,
                      )}
                  </div>
                </div>
                {snap.backups?.warning && page !== "settings" && (
                  <button className="error" onClick={() => go("settings")}>
                    Falló la copia de seguridad. Revisar configuración
                  </button>
                )}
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
                className={
                  "modal " +
                  (["profile", "sale", "refund", "workout"].includes(modal)
                    ? "big"
                    : forms[modal]
                      ? "guided-modal"
                      : "")
                }
              >
                <div className="row">
                  <Dialog.Title>
                    {title[modal] ||
                      (item.kind === modal
                        ? "Editar " +
                          (
                            {
                              member: "miembro",
                              plan: "plan",
                              promo: "promoción",
                              trainer: "entrenador",
                              machine: "equipo",
                              product: "producto",
                              supplier: "proveedor",
                            } as Row
                          )[modal]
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
