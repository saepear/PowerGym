import { Commercial } from "./Commercial";
import { Branches } from "./Branches";
import { Loyalty, Wallet, LoyaltyForm } from "./Loyalty";
import { Communications, Contact, Rule, Message } from "./Communications";
import { useReader } from "./scanner";
import {
  feedback,
  Station,
  ReaderControls,
  ReaderBadge,
  GateResult,
  GateForm,
  GateQuestion,
} from "./Gate";
import {
  normalize,
  RowMenu,
  Palette,
  modalIcons,
  subtitles,
} from "./Experience";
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
import React, { useMemo, useEffect, useState, useRef } from "react";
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

import * as I from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import "./polish.css";
import "./gate.css";

type Row = Record<string, any>;
const AttendanceChart = React.lazy(() =>
  import("./Charts").then((m) => ({ default: m.AttendanceChart })),
);
const native = isTauri();
const pages: Record<string, [string, I.LucideIcon, string]> = {
  home: ["Panel general", I.LayoutDashboard, "General"],
  member: ["Miembros", I.Users, "General"],
  plan: ["Membresías", I.CreditCard, "General"],
  loyalty: ["Fidelización", I.Award, "General"],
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
  communications: ["Comunicaciones", I.MessagesSquare, "Administración"],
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
  points: "Puntos",
  person: "Miembro",
  level: "Categoría",
  movement: "Puntos",
  sponsor: "Referente",
  member: "Miembro",
  plan: "Plan",
  discount: "Descuento ($)",
  paid: "Pago inicial ($)",
  method: "Método de pago",
  amount: "Monto ($)",
  reason: "Motivo",
  source: "Origen",
  note: "Justificación",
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
  status: "Estado",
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
  history,
  actions,
  compact = false,
  empty = "Sin registros todavía",
}: {
  rows: Row[];
  cols: string;
  history?: { kind: "audit" | "access"; member?: number; version: unknown };
  actions?: (x: Row) => React.ReactNode;
  compact?: boolean;
  empty?: string;
}) {
  const [q, Q] = useState(""),
    [sort, S] = useState<SortingState>([]),
    [from, F] = useState(""),
    [to, T] = useState("");
  const keys = cols.split(" ");
  const [expanded, expand] = useState(false),
    [conditions, filter] = useState<Record<string, string>>({}),
    [menu, context] = useState<{
      x: number;
      y: number;
      value: string;
      key: string;
    } | null>(null);
  const temporal = [
    "measured",
    "date",
    "at",
    "expires",
    "end",
    "next",
    "acquired",
  ].find((k) => keys.includes(k));
  const facets = keys.filter((k) =>
    [
      "source",
      "method",
      "role",
      "category",
      "state",
      "status",
      "trainer",
      "supplier",
      "operator",
      "plan",
      "actor",
      "physical",
      "author",
    ].includes(k),
  );
  const filtered = Object.entries(conditions).filter(([, v]) => v);
  const count = filtered.length + Number(!!from || !!to);
  const query = normalize(q);
  const [pagination, paginate] = useState({ pageSize: 10, pageIndex: 0 });
  const [pageData, updatePage] = useState<Row>({}),
    [loading, load] = useState(false),
    [failure, fail] = useState(""),
    [exporting, write] = useState(false);
  const params = {
    kind: history?.kind,
    member: history?.member,
    q: query,
    conditions,
    from,
    to,
    sort: sort[0]?.id,
    desc: sort[0]?.desc,
    limit: pagination.pageSize,
    offset: pagination.pageIndex * pagination.pageSize,
    expanded,
  };
  const signature = JSON.stringify(params);
  useEffect(() => {
    if (!history) return;
    let live = true;
    load(true);
    fail("");
    const timer = setTimeout(
      () => {
        request("history", params)
          .then((a) => {
            if (!live) return;
            if (!Array.isArray(a.items))
              throw new Error("Vuelve a iniciar sesión");
            updatePage(a);
          })
          .catch((e) => {
            if (live) {
              fail(String(e));
              updatePage({});
            }
          })
          .finally(() => {
            if (live) load(false);
          });
      },
      query ? 200 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [signature, history?.version]);
  const data: Row[] = useMemo(
    () =>
      history
        ? pageData.items || []
        : !query && !count
          ? rows
          : rows.filter((x) => {
              const day = temporal
                ? String(x[temporal] || "").slice(0, 10)
                : "";
              if ((from || to) && (!day || day < from || (!!to && day > to)))
                return false;
              return (
                filtered.every(([k, v]) => String(x[k] ?? "") === v) &&
                (!query || keys.some((k) => normalize(x[k]).includes(query)))
              );
            }),
    [history?.kind, pageData, rows, query, from, to, conditions, cols],
  );
  const total = history ? pageData.total || 0 : data.length;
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
    state: { sorting: sort, pagination },
    manualSorting: !!history,
    manualPagination: !!history,
    rowCount: total,
    onPaginationChange: paginate,
    onSortingChange: (value) => {
      S(value);
      table.setPageIndex(0);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  });
  useEffect(() => {
    if (
      table.getState().pagination.pageIndex >= Math.max(1, table.getPageCount())
    )
      table.setPageIndex(0);
  }, [total]);
  function reset() {
    Q("");
    F("");
    T("");
    filter({});
    table.setPageIndex(0);
  }
  async function csv() {
    write(true);
    fail("");
    try {
      const encode = (rows: any[][]) =>
        rows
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
      const parts = ["\ufeff", encode([keys.map((k) => labels[k])])];
      if (history) {
        for (let offset = 0; offset < total; offset += 500) {
          const res = await request("history", {
            ...params,
            batch: true,
            until: pageData.until,
            offset,
            limit: 500,
          });
          if (res.items?.length !== Math.min(500, total - offset))
            throw "El historial cambió. Actualiza y vuelve a exportar.";
          parts.push(
            "\r\n",
            encode(res.items.map((x: Row) => keys.map((k) => x[k]))),
          );
        }
      } else
        parts.push(
          "\r\n",
          encode(
            table
              .getSortedRowModel()
              .rows.map(({ original: x }) => keys.map((k) => x[k])),
          ),
        );
      const a = document.createElement("a");
      a.download = "PowerGym.csv";
      a.href = URL.createObjectURL(new Blob(parts, { type: "text/csv" }));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    } catch (e) {
      fail(String(e));
    } finally {
      write(false);
    }
  }
  return (
    <div className="panel table" aria-busy={loading}>
      {failure && (
        <p className="error" role="alert">
          {failure}
        </p>
      )}
      {!compact && (
        <>
          <div className="tools">
            <div className="input">
              <I.Search />
              <input
                aria-label="Buscar en la tabla"
                placeholder="Buscar en la tabla"
                value={q}
                onChange={(e) => {
                  Q(e.target.value);
                  table.setPageIndex(0);
                }}
              />
              {q && (
                <button title="Borrar búsqueda" onClick={() => Q("")}>
                  <I.X />
                </button>
              )}
            </div>
            {(!!temporal || facets.length > 0) && (
              <button
                className="btn"
                aria-expanded={expanded}
                onClick={() => expand(!expanded)}
              >
                <I.SlidersHorizontal />
                Filtros{count > 0 ? " · " + count : ""}
              </button>
            )}
            {(count > 0 || q) && (
              <button className="text" onClick={reset}>
                Limpiar
              </button>
            )}
            <small className="ml-auto" aria-live="polite">
              {history
                ? loading
                  ? "Consultando…"
                  : total
                : data.length === rows.length
                  ? rows.length
                  : data.length + " de " + rows.length}{" "}
              {total === 1 ? "registro" : "registros"}
            </small>
            <button
              className="btn"
              disabled={!data.length || loading || exporting}
              onClick={csv}
              title="Exportar resultados ordenados"
            >
              <I.Download />
              {exporting ? "Exportando…" : "CSV"}
            </button>
          </div>
          {expanded && (
            <div className="table-filters">
              {temporal && (
                <>
                  <label>
                    {labels[temporal]} desde
                    <input
                      type="date"
                      value={from}
                      max={to}
                      onChange={(e) => {
                        F(e.target.value);
                        table.setPageIndex(0);
                      }}
                    />
                  </label>
                  <label>
                    Hasta
                    <input
                      type="date"
                      value={to}
                      min={from}
                      onChange={(e) => {
                        T(e.target.value);
                        table.setPageIndex(0);
                      }}
                    />
                  </label>
                </>
              )}
              {facets.map((k) => (
                <label key={k}>
                  {labels[k]}
                  <select
                    value={conditions[k] || ""}
                    onChange={(e) => {
                      filter({ ...conditions, [k]: e.target.value });
                      table.setPageIndex(0);
                    }}
                  >
                    <option value="">Todos</option>
                    {Array.from(
                      new Set(
                        history
                          ? ((pageData.facets?.[k] || []) as string[])
                          : rows.map((x) => String(x[k] ?? "")).filter(Boolean),
                      ),
                    )
                      .sort()
                      .map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                  </select>
                </label>
              ))}
              {from && to && from > to && (
                <small className="error">
                  La fecha final debe ser igual o posterior a la inicial.
                </small>
              )}
            </div>
          )}
          {filtered.some(([k]) => !facets.includes(k)) && (
            <div className="active-filter">
              {filtered
                .filter(([k]) => !facets.includes(k))
                .map(([k, v]) => (
                  <button
                    key={k}
                    className="pill"
                    onClick={() => filter({ ...conditions, [k]: "" })}
                  >
                    {labels[k]} · {v}
                    <I.X />
                  </button>
                ))}
            </div>
          )}
        </>
      )}
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {table.getHeaderGroups()[0].headers.map((h) => (
                <th
                  key={h.id}
                  aria-sort={
                    h.column.getIsSorted() === "asc"
                      ? "ascending"
                      : h.column.getIsSorted()
                        ? "descending"
                        : "none"
                  }
                >
                  <button onClick={h.column.getToggleSortingHandler()}>
                    {String(h.column.columnDef.header)}
                    {h.column.getIsSorted() === "asc" ? (
                      <I.ArrowUp />
                    ) : h.column.getIsSorted() ? (
                      <I.ArrowDown />
                    ) : (
                      <I.ArrowUpDown />
                    )}
                  </button>
                </th>
              ))}
              {actions && <th className="action-col">Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((c) => (
                  <td
                    key={c.id}
                    data-field={c.column.id}
                    onContextMenu={(e) => {
                      const v = c.getValue();
                      if (compact || v == null || v === "") return;
                      e.preventDefault();
                      context({
                        x: e.clientX,
                        y: e.clientY,
                        value: String(v),
                        key: c.column.id,
                      });
                    }}
                  >
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
                {actions && (
                  <td className="action-col">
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
      {menu && (
        <RowMenu
          menu={menu}
          close={() => context(null)}
          filter={() => {
            filter({ ...conditions, [menu.key]: menu.value });
            expand(facets.includes(menu.key));
            table.setPageIndex(0);
          }}
        />
      )}
      {!data.length && !loading && !failure && (
        <div className="empty">
          <I.Inbox />
          <b>{q || count ? "Sin coincidencias" : empty}</b>
          {!compact && (
            <small>
              {q || count
                ? "Cambia la búsqueda o limpia los filtros para ver todos los registros."
                : "Los registros aparecerán aquí cuando se guarde la primera operación."}
            </small>
          )}
        </div>
      )}
      {total > 10 && (
        <div className="tools justify-end">
          <select
            className="mr-auto"
            aria-label="Filas por página"
            value={table.getState().pagination.pageSize}
            onChange={(e) => table.setPageSize(+e.target.value)}
          >
            {[10, 25, 50].map((n) => (
              <option key={n} value={n}>
                {n} por página
              </option>
            ))}
          </select>
          Página {table.getState().pagination.pageIndex + 1} de{" "}
          {table.getPageCount()}
          <button
            title="Página anterior"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <I.ChevronLeft />
          </button>
          <button
            title="Página siguiente"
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
function App() {
  const [offline, setOffline] = useState(false),
    [stale, setStale] = useState(false);
  const network = useRef(false),
    polling = useRef(false);
  const base = useRef<number | undefined>(undefined);
  const [media, mediaSet] = useState<Row>({});
  const { page, go, modal, show, item } = useUI();
  const [snap, set] = useState<Row>({}),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [toast, N] = useState(""),
    [small, C] = useState(localStorage.sidebar === "small"),
    [light, L] = useState(localStorage.theme === "light"),
    [reduce, R] = useState(localStorage.reduce === "1"),
    [period, P] = useState("Hoy"),
    [event, publish] = useState<Row>(),
    [tab, setTab] = useState("Resumen"),
    [discard, askDiscard] = useState(false),
    [reveal, see] = useState(false),
    [recovery, setRecovery] = useState(false),
    [loginNote, setLoginNote] = useState(""),
    [pupil, selectPupil] = useState(0),
    [receipt, H] = useState<Row>({});
  const dirty = useRef(false),
    modalBox = useRef<HTMLDivElement>(null),
    toastTimer = useRef(0);
  function dismiss() {
    if (busy) return;
    if (
      dirty.current ||
      modalBox.current?.querySelector(
        ".cartline .counter input:not(:placeholder-shown)",
      )
    )
      askDiscard(true);
    else show();
  }
  const lock = useRef(false),
    timer = useRef(0),
    queue = useRef(Promise.resolve()),
    session = useRef(0);
  network.current = !!snap.site;
  const user = snap.user || {},
    admin = user.role === "Administrador",
    desk = admin || user.role === "Recepción",
    sport = admin || user.role === "Entrenador";
  const kiosk = user.role === "Quiosco",
    cfg = snap.gate || {};
  const readable = (desk || kiosk) && can(user, "access");
  const [prompt, setPrompt] = useState<Row>();
  const pending = useRef<Row | undefined>(undefined);
  function answer(choice?: string) {
    const p = pending.current;
    if (!p) return;
    pending.current = undefined;
    setPrompt(undefined);
    if (choice && performance.now() < p.deadline)
      run("access", { ticket: p.ticket, choice });
    else run("access", { ticket: p.ticket, choice: "Cancelar" });
  }
  const question = prompt ? (
    <GateQuestion prompt={prompt} answer={answer} />
  ) : null;
  const reader = useReader(
    readable ? user.id : 0,
    cfg,
    page === "access",
    (doc) => run("access", { doc, camera: true }),
    !!prompt,
  );
  useEffect(() => {
    pending.current = undefined;
    setPrompt(undefined);
    publish(undefined);
    window.clearTimeout(timer.current);
  }, [user.id]);
  useEffect(() => {
    if (!kiosk || !native) return;
    const win = getCurrentWindow();
    void win.setFullscreen(true);
    return () => {
      void win.setFullscreen(false);
    };
  }, [kiosk]);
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
    grouped = useMemo(() => {
      const index = new Map<number, Row[]>();
      for (const plan of subs)
        if (!plan.cancel)
          for (const id of new Set([plan.member, ...(plan.members || [])])) {
            if (!index.has(id)) index.set(id, []);
            index.get(id)!.push(plan);
          }
      return index;
    }, [snap.data]),
    members = useMemo(
      () =>
        list("member").map((m) => {
          const plans = grouped.get(m.id) || [];
          const a =
            plans.find((x) => x.active) ||
            plans.find((x) => x.freeze) ||
            plans[0];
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
        }),
      [grouped, today],
    );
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
                ? "home member plan loyalty access shift sale product class"
                : "member routine class trainer"
              )
                .split(" ")
                .includes(k),
        );
  const access = list("access"),
    inside = members.filter((m) => m.inside),
    active = members.filter((x) => x.status === "Activa"),
    due = active.filter(
      (x) =>
        Date.parse(x.end) - Date.parse(today) < gym.renew_days * 86400000 &&
        !grouped.get(x.id)?.some((a) => a.start > x.end),
    ),
    pct = Math.round((100 * inside.length) / (gym.capacity || 1));
  const idle = active
    .map(
      (m) =>
        ({
          ...m,
          absent: Math.floor(
            (Date.parse(today) -
              Date.parse((m.lastEntry || m.at).slice(0, 10))) /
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
  function run(op: string, v: Row = {}) {
    const background =
      (op === "access" && !v.direction) || op === "read" || op === "poll";
    if (
      offline &&
      network.current &&
      !["poll", "read", "logout"].includes(op)
    ) {
      E(
        "Espera a recuperar la conexión y comprueba los últimos movimientos antes de continuar.",
      );
      return Promise.resolve();
    }
    if (!background) {
      if (lock.current) return Promise.resolve();
      lock.current = true;
      B(true);
      E("");
    }
    if (network.current && !background && base.current)
      v = { ...v, _base: base.current };
    const generation = session.current;
    queue.current = queue.current.then(async () => {
      if (generation !== session.current) {
        if (!background) {
          lock.current = false;
          B(false);
        }
        return;
      }
      if (op === "access" && pending.current && !v.ticket && !v.direction)
        return;
      await processRequest(op, v, background);
    });
    return queue.current;
  }
  function announce(result: Row) {
    publish(result);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => publish(undefined),
      feedback(result, cfg),
    );
  }
  async function processRequest(op: string, v: Row, background: boolean) {
    try {
      const res = await request(op, v);
      if (res.site) {
        setOffline(false);
        setStale(!!res.stale);
      }
      if (res.unchanged) return;
      if (op === "poll") op = "read";
      if (op === "verify") {
        show("restore", res.verification);
        return;
      }
      if (op === "new_code") {
        show("secret", { token: res.result });
        res.result = null;
      }
      if (op === "gate_settings") {
        pending.current = undefined;
        setPrompt(undefined);
      }
      if (op === "access" && res.user) {
        if (res.result.status === "Confirmar") {
          publish(undefined);
          pending.current = {
            ...res.result,
            deadline: performance.now() + 10000,
          };
          setPrompt(pending.current);
          set({ ...res, result: null });
          return;
        }
        if (v.choice === "Cancelar") return;
        if (v.direction && res.result.status === "Denegado") {
          set(res);
          E(res.result.reason);
          return;
        }
        announce(res.result);
        if (v.direction) show();
        set({ ...res, result: null });
        return;
      }
      set(res);
      if (op === "new_code") return;
      if (!res.user) {
        show();
        H({});
        mediaSet({});
        publish(undefined);
        pending.current = undefined;
        setPrompt(undefined);
        N("");
        if (op === "logout" || op === "restore" || user.id) session.current++;
        setRecovery(false);
        setLoginNote(
          res.expired
            ? "La sesión de la sede terminó. Comprueba el acceso y vuelve a entrar."
            : res.recovered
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
      else if (op === "redeem" || op === "refer")
        show("wallet", { id: v.member });
      else if (op === "message" && v.status === "Preparado") {
        const a = res.data.message.find((m: Row) => m.id === v.id);
        if (!native && a?.status === "Preparado")
          window.open(
            "https://wa.me/" + a.phone + "?text=" + encodeURIComponent(a.body),
            "_blank",
            "noopener,noreferrer",
          );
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
          const saved: Row = {
            permissions: "Permisos actualizados",
            open: "Turno abierto",
            close: "Turno cerrado",
            progress: "Medición registrada",
            stock: "Inventario actualizado",
            change_password: "Contraseña actualizada",
            reset_password: "Contraseña restablecida",
            cancel_event: "Sesión cancelada",
            reserve: v.cancel
              ? "Reserva cancelada"
              : res.data.reserve?.[0]?.waiting
                ? "Miembro en lista de espera"
                : "Reserva confirmada",
            session: "Sesión programada",
            class: "Clase programada",
          };
          N(op === "backup" ? res.result : saved[op] || "Cambios guardados");
          window.clearTimeout(toastTimer.current);
          toastTimer.current = window.setTimeout(
            () => N(""),
            op === "backup" ? 10000 : 2600,
          );
        }
      }
    } catch (e) {
      if (
        network.current &&
        (op === "poll" || op === "read" || String(e).includes("Sin conexión"))
      )
        setOffline(true);
      if (v.choice === "Cancelar") return;
      if (op === "access" && !v.direction)
        announce({
          status: "Denegado",
          name: "No se pudo registrar",
          reason: kiosk ? "Solicita ayuda en recepción" : String(e),
        });
      else E(String(e));
    } finally {
      if (!background) {
        B(false);
        lock.current = false;
      }
    }
  }
  const sessionUser = useRef(0);
  sessionUser.current = user.id || 0;
  useEffect(() => {
    run("read");
    let ticks = 0;
    const clock = setInterval(() => {
      ticks++;
      if (lock.current || !sessionUser.current || polling.current) return;
      if (!network.current && ticks % 12) return;
      const hold = !!useUI.getState().modal;
      polling.current = true;
      run(network.current && (ticks % 12 || hold) ? "poll" : "read", {
        hold,
      }).finally(() => {
        polling.current = false;
      });
    }, 5000);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    base.current = modal ? snap.site?.revision : undefined;
    if (!modal && stale && network.current && sessionUser.current) run("read");
    see(false);
    dirty.current = false;
    askDiscard(false);
    setTab("Resumen");
    modalBox.current?.scrollTo(0, 0);
    E("");
  }, [modal, page, item.id]);
  useEffect(() => {
    document.querySelector(".workspace main")?.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (!user.id || kiosk || document.querySelector("dialog[open]")) return;
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!modal) show("search");
      }
      if (e.ctrlKey && e.key === "Enter" && modal && !discard) {
        e.preventDefault();
        modalBox.current
          ?.querySelector<HTMLButtonElement>(
            "form button.primary:not([disabled])",
          )
          ?.click();
      }
      if (e.key === "F2" && desk && !modal) {
        e.preventDefault();
        go("access");
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [user.id, modal, discard]);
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
          close={dismiss}
        />
      );
    return (
      <form key={op + (snap.site?.branch || "")} onSubmit={submit}>
        <div className="fields single">
          {forms[op][1].split(" ").map((k) => (
            <label key={k}>
              {k === "name" ? "Usuario" : labels[k]}
              {k === "password" && (
                <button
                  className="reveal"
                  type="button"
                  title={reveal ? "Ocultar contraseña" : "Mostrar contraseña"}
                  onClick={() => see(!reveal)}
                >
                  {reveal ? <I.EyeOff /> : <I.Eye />}
                </button>
              )}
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
    const bins: number[] =
      snap.attendance?.hours?.[
        period === "Hoy" ? 0 : period === "Este mes" ? 2 : 1
      ] || Array(12).fill(0);
    const visitCount = bins.reduce((a, b) => a + b, 0);
    const hours = Array.from({ length: 12 }, (_, i) => ({
      label: String(2 * i).padStart(2, "0") + ":00",
      count: bins[i],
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
              {visitCount === 1
                ? "1 entrada registrada"
                : visitCount + " entradas registradas"}
              {visitCount > 0 &&
                " · Mayor afluencia desde las " +
                  hours.reduce((a, b) => (a.count >= b.count ? a : b)).label}
            </small>
            <div className="graph">
              <React.Suspense fallback={<small>Cargando gráfica…</small>}>
                <AttendanceChart hours={hours} reduce={reduce} />
              </React.Suspense>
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
  function overview() {
    const stats: Record<string, () => [string, number][]> = {
      member: () => [
        ["Miembros", members.length],
        ["Activos", active.length],
        ["Por vencer", due.length],
        ["Sin plan", members.filter((m) => !m.plan).length],
      ],
      machine: () => [
        ["Equipos", list("machine").length],
        [
          "En mantenimiento",
          list("machine").filter((m) => m.state === "En mantenimiento").length,
        ],
        [
          "Revisión pendiente",
          list("machine").filter((m) => m.next && m.next <= today).length,
        ],
      ],
      product: () => [
        ["Productos", list("product").length],
        [
          "Stock bajo",
          list("product").filter((x) => x.available <= x.min).length,
        ],
        [
          "Unidades vencidas",
          list("product").reduce((v, p) => v + p.qty - p.available, 0),
        ],
        ["Proveedores", list("supplier").length],
      ],
      class: () => [
        [
          "Sesiones de hoy",
          list("class").filter((x) => !x.cancelled && x.date.startsWith(today))
            .length,
        ],
        [
          "Reservas de hoy",
          list("reserve").filter(
            (x) => !x.cancelled && !x.waiting && x.date.startsWith(today),
          ).length,
        ],
        [
          "En espera hoy",
          list("reserve").filter(
            (x) => !x.cancelled && x.waiting && x.date.startsWith(today),
          ).length,
        ],
      ],
      user: () => [
        ["Cuentas", list("user").length],
        ["Habilitadas", list("user").filter((x) => !x.disabled).length],
        ["Deshabilitadas", list("user").filter((x) => x.disabled).length],
      ],
      routine: () => [
        ["Rutinas", list("routine").length],
        [
          "Alumnos con rutina",
          new Set(list("routine").map((x) => x.member)).size,
        ],
      ],
      plan: () => [
        ["Planes", list("plan").length],
        ["Contratos activos", subs.filter((x) => x.active).length],
        ["Con saldo", subs.filter((x) => !x.cancel && x.price > x.paid).length],
      ],
    };
    if (!stats[page]) return null;
    return (
      <div className="overview">
        {stats[page]().map(([k, v]) => (
          <div key={k}>
            <b>{v}</b>
            <small>{k}</small>
          </div>
        ))}
      </div>
    );
  }
  const club = {
    data: snap.loyalty,
    list,
    show,
    admin,
    write: can(user, "loyalty"),
    table: (
      rows: Row[],
      cols: string,
      actions?: (x: Row) => React.ReactNode,
    ) => <Table key={cols} {...{ rows, cols, actions }} />,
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
                    {p.days} {p.days === 1 ? "día" : "días"} ·{" "}
                    {p.limit || "Sin límite de"}{" "}
                    {p.limit === 1 ? "visita" : "visitas"} ·{" "}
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
      case "loyalty":
        return desk ? <Loyalty {...club} /> : null;
      case "promo":
        return table(
          list("promo").filter((x) => !x.member),
          "name code discount_kind discount_value max uses expires",
          edit,
        );
      case "access":
        return (
          <>
            {readable ? (
              <Station
                question={modal ? null : question}
                cfg={cfg}
                reader={reader}
                event={event}
                kiosk={kiosk}
                admin={admin}
                run={run}
                show={show}
                modal={modal}
                profile={(id) => show("profile", get("member", id))}
                daily={snap.attendance?.daily || {}}
                count={inside.length}
                capacity={gym.capacity}
              />
            ) : (
              <section className="panel">
                Tu cuenta solo permite consultar los accesos.
              </section>
            )}
            {desk && (
              <>
                <h2>Movimientos de acceso</h2>
                <Table
                  rows={[]}
                  cols="at name status reason source note"
                  history={{ kind: "access", version: snap.data }}
                />
                {!!inside.length && (
                  <>
                    <h2>Dentro del gimnasio</h2>
                    {table(inside, "name doc plan")}
                  </>
                )}
              </>
            )}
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
              <section className="panel closed-shift">
                <i>
                  <I.LockKeyhole />
                </i>
                <div>
                  <h2>Caja cerrada</h2>
                  <small>
                    Abre un turno para registrar cobros y movimientos.
                  </small>
                </div>
              </section>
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
                  onClick={() =>
                    show("confirm", {
                      op: "toggle",
                      payload: { id: x.id },
                      name: x.name,
                      action: x.disabled
                        ? "Habilitar cuenta"
                        : "Deshabilitar cuenta",
                      description: x.disabled
                        ? "La cuenta podrá volver a iniciar sesión."
                        : "La cuenta perderá acceso. Su historial se conservará.",
                    })
                  }
                >
                  {x.disabled ? "Habilitar" : "Deshabilitar"}
                </button>
              </div>
            ),
        );
      case "audit":
        return (
          <Table
            rows={[]}
            cols="at actor name target"
            history={{ kind: "audit", version: snap.data }}
            actions={(x) => btn("journal", "Ver detalle", x)}
          />
        );
      case "finance":
      case "report": {
        const heat: number[][] = snap.attendance.heat;
        const peak = Math.max(1, ...heat.flat());
        const totals = new Map<string, number>();
        for (const x of current)
          if (x.category === "Membresías")
            totals.set(x.name, (totals.get(x.name) || 0) + x.amount);
        const byPlan = Array.from(totals, ([name, value]) => ({ name, value }));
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
                    count: snap.attendance.counts[m.id] || 0,
                  })),
                  "name plan count",
                )}
              </>
            )}
          </>
        );
      }
      case "communications":
        return admin ? (
          <Communications info={snap.comm} list={list} show={show} />
        ) : null;
      case "settings":
        return (
          <>
            {native && (
              <section className="panel row">
                <div>
                  <h2>
                    <I.ShieldCheck /> PowerGym
                  </h2>
                  <small>
                    Licencia de esta instalación y actualizaciones de Windows
                  </small>
                </div>
                <button
                  className="btn"
                  onClick={() =>
                    window.dispatchEvent(new Event("product-panel"))
                  }
                >
                  Licencia y actualizaciones
                </button>
              </section>
            )}
            <section className="panel">
              <h2>{gym.name}</h2>
              <p>
                Capacidad de {gym.capacity} personas · COP ·{" "}
                {snap.site ? "Servidor central" : "Base local"}
              </p>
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
            <section className="panel row">
              <div>
                <h2>
                  <I.ScanLine />
                  Control de acceso
                </h2>
                <small>
                  {cfg.mode}{" "}
                  {cfg.mode === "Automático" &&
                    "· Confirmación a los " + cfg.ask_minutes + " min"}{" "}
                  · Protección de {cfg.delay} s por persona · Cierre automático{" "}
                  {cfg.cleanup ? "activado" : "desactivado"}
                </small>
              </div>
              <button className="btn" onClick={() => show("gate")}>
                Configurar lector
              </button>
            </section>
            {snap.site ? (
              <section className="panel">
                <h2>
                  <I.Server /> {snap.site.label}
                </h2>
                <p>
                  Código de sede · {snap.site.branch} · Versión{" "}
                  {snap.site.revision}
                </p>
                <small>
                  Las copias se gestionan en PostgreSQL. Para cambiar de
                  sucursal, cierra la sesión.
                </small>
              </section>
            ) : (
              <Backups info={snap.backups} run={run} busy={busy} />
            )}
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
    const sections = [
      "Resumen",
      ...(desk ? ["Pagos", "Asistencia", "Fidelización"] : []),
      ...(sport ? ["Rutinas"] : []),
      ...(user.physical ? ["Progreso"] : []),
    ];
    const currentPlan = own("sub").find((a) => a.active),
      left = currentPlan
        ? Math.max(
            0,
            (Date.parse(currentPlan.end) - Date.parse(today)) / 86400000,
          )
        : 0;
    return (
      <div className="stack member-profile">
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
              {can(user, "member") && (
                <button className="btn" onClick={() => show("contact", m)}>
                  <I.MessageCircle />
                  Contacto
                </button>
              )}
              {btn("card", "Carné QR", { id: m.id }, false, I.QrCode)}
              {btn("member", "Editar", m)}
            </div>
          )}
        </div>
        <div className="profile-tabs">
          {sections.map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === "Resumen" && (
          <>
            {currentPlan && (
              <div className="validity">
                <div className="row">
                  <b>{currentPlan.name}</b>
                  <span>
                    {!left
                      ? "Vence hoy"
                      : left === 1
                        ? "Vence mañana"
                        : left + " días restantes"}
                  </span>
                </div>
                <progress
                  value={1 + left}
                  max={
                    1 +
                    (Date.parse(currentPlan.end) -
                      Date.parse(currentPlan.start)) /
                      86400000
                  }
                />
                <small>
                  Vigente hasta el {date(currentPlan.end)} · {currentPlan.used}{" "}
                  {currentPlan.used === 1 ? "visita" : "visitas"}
                  {currentPlan.limit ? " de " + currentPlan.limit : ""}
                </small>
              </div>
            )}
            <div className="fields">
              {[
                "doc",
                "phone",
                "email",
                "emergency",
                "notes",
                "at",
                "trainer",
              ].map((k) =>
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
                    {a.used === 1 ? "visita" : "visitas"}{" "}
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
                            onClick={() =>
                              show("confirm", {
                                op: "freeze",
                                payload: a,
                                name: m.name + " · " + a.name,
                                action: a.freeze
                                  ? "Reactivar membresía"
                                  : "Congelar membresía",
                                description: a.freeze
                                  ? "Se reanudará la vigencia del plan."
                                  : "Se suspenderá el acceso de los integrantes de este plan.",
                              })
                            }
                          >
                            {a.freeze ? "Reactivar" : "Congelar"}
                          </button>
                        )}
                        {btn("cancel", "Cancelar plan", a)}
                      </div>
                    )}
                  </div>
                ))}
                {!own("sub").length && (
                  <small>Todavía no hay un plan asignado.</small>
                )}
              </>
            )}
          </>
        )}
        {desk && tab === "Fidelización" && <Wallet p={club} member={m.id} />}
        {desk && tab === "Pagos" && (
          <Table compact rows={own("payment")} cols="at name amount method" />
        )}
        {desk && tab === "Asistencia" && (
          <Table
            compact
            rows={[]}
            history={{ kind: "access", member: m.id, version: snap.data }}
            cols="at status reason"
          />
        )}
        {sport && tab === "Rutinas" && (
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
        {user.physical && tab === "Progreso" && (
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
    if (modal === "wallet") return <Wallet p={club} member={item.id} />;
    if (["program", "reward", "redeem", "refer"].includes(modal))
      return (
        <LoyaltyForm
          key={modal}
          p={club}
          op={modal}
          item={item}
          run={run}
          busy={busy}
        />
      );
    if (modal === "contact")
      return (
        <Contact
          member={item}
          pref={list("contact").find((x) => x.member === item.id)}
          run={run}
          busy={busy}
        />
      );
    if (modal === "comm_rule")
      return <Rule item={item} info={snap.comm} run={run} busy={busy} />;
    if (modal === "message")
      return <Message item={get("message", item.id)} run={run} busy={busy} />;
    if (modal === "gate" && admin)
      return <GateForm cfg={cfg} run={run} busy={busy} close={dismiss} />;
    if (modal === "reader")
      return (
        <div className="stack">
          <b>Lector · {reader.status}</b>
          <p>
            {reader.error ||
              (cfg.background
                ? "La cámara puede registrar accesos mientras trabajas en otros módulos."
                : "La cámara se activa en Control de acceso.")}
          </p>
          {cfg.background || page === "access" ? (
            <ReaderControls
              reader={reader}
              settings={admin ? () => show("gate") : undefined}
            />
          ) : (
            admin && (
              <button className="btn" onClick={() => show("gate")}>
                Configurar
              </button>
            )
          )}
          {page !== "access" && (
            <button className="btn primary" onClick={() => go("access")}>
              Ir a Control de acceso
            </button>
          )}
        </div>
      );
    if (modal === "unlock")
      return (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            run("logout", {
              current: new FormData(e.currentTarget).get("current"),
            });
          }}
        >
          <label>
            Contraseña de la cuenta del quiosco
            <input autoFocus required type="password" name="current" />
          </label>
          <button className="btn primary" disabled={busy}>
            Cerrar sesión
          </button>
        </form>
      );
    if (modal === "correct")
      return (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            run("access", {
              doc: form.get("doc"),
              direction: form.get("direction"),
              reason: form.get("reason"),
              confirmed: form.has("confirmed"),
            });
          }}
        >
          <p>
            Registra un movimiento excepcional sin esperar el bloqueo por
            repetición. Se conserva el historial y se valida la membresía para
            entrar.
          </p>
          <label>
            Documento o código
            <input required name="doc" autoFocus />
          </label>
          <label>
            Movimiento
            <select required name="direction" defaultValue="">
              <option value="" disabled>
                Selecciona el movimiento
              </option>
              <option>Entrada</option>
              <option>Salida</option>
            </select>
          </label>
          <label>
            Justificación
            <input required minLength={4} name="reason" />
          </label>
          {cfg.confirm && (
            <label className="gate-check">
              <input type="checkbox" required name="confirmed" />
              Confirmo que verifiqué el movimiento
            </label>
          )}
          <button className="btn primary" disabled={busy}>
            Registrar corrección
          </button>
        </form>
      );

    if (modal === "confirm")
      return (
        <div className="stack">
          <b>{item.name}</b>
          <p>{item.description}</p>
          <div className="actions">
            <button className="btn" onClick={() => show()}>
              Volver
            </button>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => run(item.op, item.payload)}
            >
              {item.action}
            </button>
          </div>
        </div>
      );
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
          close={dismiss}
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
          close={dismiss}
        />
      );
    if (forms[modal]) return form(modal);
    switch (modal) {
      case "profile":
        return profile();
      case "search":
        return (
          <Palette
            pages={pages}
            allowed={allowed}
            members={members}
            go={go}
            profile={(m) => show("profile", m)}
          />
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
  const ModalIcon = modalIcons[modal] || pages[page][1];
  const title: Row = {
    wallet: "Puntos del miembro",
    program: "Configurar programa",
    reward: "Recompensa",
    redeem: "Confirmar recompensa",
    refer: "Vincular referido",
    contact: "Preferencias de contacto",
    comm_rule: "Editar automatización",
    message: "Detalle de comunicación",
    gate: "Control de acceso",
    reader: "Lector de acceso",
    unlock: "Salir del quiosco",
    correct: "Corregir registro de acceso",
    confirm: item.action,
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
        {!kiosk && <WindowBar />}
        {native && !kiosk && <Commercial signedIn={!!user.id} admin={admin} />}
        {user.id > 0 && (offline || stale) && (
          <div className="site-offline" role="status">
            {offline
              ? "Sin conexión · Última vista disponible. Reconectando…"
              : "Hay cambios en la sede. Cierra el formulario para actualizar."}
          </div>
        )}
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
                <I.Database />{" "}
                {snap.site
                  ? snap.site.label + " · " + snap.site.branch
                  : native
                    ? "Almacenamiento local · Sin conexión"
                    : "Vista temporal"}
              </div>
            </section>
            <article>
              {snap.setup === undefined ? (
                <div className="skeleton" role="status">
                  {error || (
                    <>
                      <span>Iniciando PowerGym…</span>
                      <div />
                      <div />
                      <div />
                    </>
                  )}
                </div>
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
                      {native && !busy && (
                        <Branches
                          site={snap.site}
                          request={request}
                          connected={(a) => {
                            set(a);
                            E("");
                            setLoginNote("");
                            setOffline(false);
                            setStale(false);
                          }}
                        />
                      )}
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
          <div
            className={"workspace " + (kiosk ? "kiosk" : small ? "small" : "")}
          >
            {!kiosk && (
              <aside>
                {brand}
                <nav>
                  {allowed.map((k, i) => {
                    const [name, Icon, group] = pages[k];
                    return (
                      <React.Fragment key={k}>
                        {group !== pages[allowed[i - 1]]?.[2] && (
                          <h4>{group}</h4>
                        )}
                        <button
                          className={page === k ? "selected" : ""}
                          aria-current={page === k ? "page" : undefined}
                          aria-label={name}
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
                    <small title={user.role}>{user.role}</small>
                  </div>
                  <button title="Cerrar sesión" onClick={() => run("logout")}>
                    <I.LogOut />
                  </button>
                </footer>
              </aside>
            )}
            <main>
              {!kiosk && (
                <header>
                  <button
                    title="Alternar barra lateral"
                    onClick={() => {
                      localStorage.sidebar = small ? "full" : "small";
                      C(!small);
                    }}
                  >
                    <I.PanelLeft />
                  </button>
                  {snap.site ? (
                    <span
                      className="site-status"
                      title={
                        "Sede " +
                        snap.site.branch +
                        " · Versión " +
                        snap.site.revision
                      }
                    >
                      {offline ? "Sin conexión" : snap.site.label}
                    </span>
                  ) : (
                    <span>{pages[page][2]}</span>
                  )}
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
                  {readable && (
                    <ReaderBadge reader={reader} open={() => show("reader")} />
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
                    {!!(alerts.length + notices.length) && (
                      <b className="dot" />
                    )}
                  </button>
                </header>
              )}
              <motion.article
                data-page={page}
                key={page}
                initial={reduce ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
              >
                {!kiosk && (
                  <div className="row heading">
                    <div>
                      <h1>{pages[page][0]}</h1>
                      <small className="capitalize">
                        {subtitles[page] ||
                          new Date().toLocaleDateString("es-CO", {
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
                )}
                {snap.backups?.warning && page !== "settings" && (
                  <button className="error" onClick={() => go("settings")}>
                    Falló la copia de seguridad. Revisar configuración
                  </button>
                )}
                {overview()}
                {content()}
              </motion.article>
            </main>
            <Dialog.Root
              open={!!modal}
              onOpenChange={(open) => {
                if (!open) dismiss();
              }}
            >
              <Dialog.Overlay className="overlay" />
              <Dialog.Content
                ref={modalBox}
                data-modal={modal}
                onChangeCapture={(e) => {
                  if (
                    (e.target as HTMLElement).closest("form") &&
                    modal !== "reserve" &&
                    modal !== "sale"
                  )
                    dirty.current = true;
                }}
                onEscapeKeyDown={(e) => {
                  if (discard) {
                    e.preventDefault();
                    askDiscard(false);
                  }
                }}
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
                    {modal !== "result" && (
                      <i>
                        <ModalIcon />
                      </i>
                    )}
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
                {discard && (
                  <div className="discard" role="alert">
                    <span>Hay cambios sin guardar.</span>
                    <button
                      className="btn"
                      autoFocus
                      onClick={() => askDiscard(false)}
                    >
                      Seguir editando
                    </button>
                    <button className="btn danger" onClick={() => show()}>
                      Descartar
                    </button>
                  </div>
                )}
                {question}
                <div className="dialog-body" inert={discard}>
                  {dialog()}
                </div>
                {!forms[modal] && error && <p className="error">{error}</p>}
              </Dialog.Content>
            </Dialog.Root>
            {page !== "access" && !modal && question}
            {event && cfg.alerts && !kiosk && (page !== "access" || modal) && (
              <div className={"gate-notice" + (modal ? " compact-gate" : "")}>
                <GateResult event={event} cfg={cfg} />
              </div>
            )}
            {!modal && (toast || error) && (
              <div
                role="status"
                className={"toast " + (error ? "failed" : "")}
                onClick={() => {
                  E("");
                  N("");
                }}
              >
                {error ? <I.CircleAlert /> : <I.CircleCheck />}
                {error || toast}
                <I.X />
              </div>
            )}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
