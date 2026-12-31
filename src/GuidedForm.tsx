import { ChoiceSearch } from "./Experience";
import { useState, type FormEventHandler } from "react";
import { ArrowRight, Info, AlertTriangle, Check } from "lucide-react";
type Row = Record<string, any>;
type Guide = { steps: [string, string, string][]; action: string };
const guides: Record<string, Guide> = {
  member: {
    steps: [
      [
        "name",
        "Identificación",
        "El documento identifica al miembro en recepción.",
      ],
      ["phone", "Contacto", "Añade sus datos y un contacto de emergencia."],
      ["code", "Perfil y acceso", "Puedes completar el perfil más adelante."],
    ],
    action: "Registrar miembro",
  },
  plan: {
    steps: [
      ["name", "Nombre y tarifa", "Precio total del plan en pesos."],
      ["days", "Vigencia y visitas", "Usa 0 para visitas ilimitadas."],
      [
        "family_limit",
        "Cobertura",
        "Incluye al titular en el número de personas.",
      ],
    ],
    action: "Crear plan",
  },
  promo: {
    steps: [
      ["name", "Campaña", "Comparte el código con los miembros."],
      ["kind", "Descuento", "Elige un porcentaje o un monto en pesos."],
      ["max", "Vigencia y usos", "Sin fecha, el código no caduca."],
    ],
    action: "Crear promoción",
  },
  subscribe: {
    steps: [
      [
        "member",
        "Selecciona el miembro",
        "Identifica al titular por nombre y documento.",
      ],
      [
        "plan",
        "Elige el plan",
        "La renovación empieza al terminar el plan actual.",
      ],
      ["paid", "Confirma el cobro", "Puedes registrar el total o un abono."],
    ],
    action: "Confirmar membresía",
  },
  open: {
    steps: [
      [
        "opening",
        "Fondo de apertura",
        "Cuenta el efectivo disponible antes del primer cobro. Este monto no se suma a las ventas.",
      ],
    ],
    action: "Abrir turno",
  },
  close: {
    steps: [
      [
        "actual",
        "Arqueo de caja",
        "Cuenta el efectivo físico, incluido el fondo inicial. Excluye pagos con tarjeta y transferencias.",
      ],
    ],
    action: "Confirmar cierre",
  },
  pay: {
    steps: [
      [
        "amount",
        "Abono a la membresía",
        "El pago se descontará del saldo pendiente del titular.",
      ],
    ],
    action: "Registrar abono",
  },
  cancel: {
    steps: [
      [
        "reason",
        "Fin de la membresía",
        "Se cancelará el plan de todos sus integrantes. Los pagos se conservan y no se genera un reembolso.",
      ],
    ],
    action: "Confirmar cancelación",
  },
  movement: {
    steps: [
      ["type", "Movimiento de caja", "Elige si entra o sale dinero."],
      [
        "amount",
        "Importe y medio",
        "Escribe el valor en positivo en ambos casos.",
      ],
    ],
    action: "Registrar movimiento",
  },
  supplier: {
    steps: [
      [
        "name",
        "Datos del proveedor",
        "Vincula este proveedor a productos y entradas de inventario.",
      ],
    ],
    action: "Crear proveedor",
  },
  reverse: {
    steps: [
      [
        "reason",
        "Revertir movimiento",
        "Se creará un movimiento opuesto en el turno actual sin borrar el original.",
      ],
    ],
    action: "Confirmar reversión",
  },
  product: {
    steps: [
      ["name", "Producto y precio", "Define el precio de venta por unidad."],
      [
        "cost",
        "Costo y reposición",
        "Recibirás una alerta al llegar al mínimo.",
      ],
      [
        "supplier_id",
        "Datos por defecto",
        "Puedes cambiarlos al recibir cada lote.",
      ],
    ],
    action: "Crear producto",
  },
  stock: {
    steps: [
      [
        "product",
        "Producto y movimiento",
        "Una entrada suma unidades y una salida las resta.",
      ],
      ["qty", "Cantidad y motivo", "Explica el ajuste para el historial."],
    ],
    action: "Aplicar ajuste",
  },
  trainer: {
    steps: [
      [
        "name",
        "Datos del entrenador",
        "Identifica al profesional y su contacto.",
      ],
      [
        "hours",
        "Disponibilidad",
        "Indica los turnos y las disciplinas que imparte.",
      ],
    ],
    action: "Registrar entrenador",
  },
  link: {
    steps: [
      [
        "trainer",
        "Ficha y permisos",
        "La cuenta solo verá los alumnos asignados a esta ficha.",
      ],
    ],
    action: "Guardar vínculo",
  },
  session: {
    steps: [
      ["member", "Alumno y actividad", "Selecciona a quién vas a entrenar."],
      ["date", "Horario", "Indica el inicio y la duración de cada sesión."],
    ],
    action: "Programar sesión",
  },
  progress: {
    steps: [
      [
        "member",
        "Alumno y fecha",
        "Registra una o varias medidas. Deja en blanco las que no hayas tomado.",
      ],
      [
        "kg",
        "Medidas opcionales",
        "Solo el personal autorizado podrá consultar este historial.",
      ],
    ],
    action: "Guardar medición",
  },
  class: {
    steps: [
      ["name", "Clase y responsable", "Elige la actividad y quién la dirige."],
      [
        "date",
        "Horario y cupos",
        "Define cuándo empieza y cuántas personas pueden asistir.",
      ],
    ],
    action: "Programar clase",
  },
  reserve: {
    steps: [
      [
        "class",
        "Clase y asistente",
        "Selecciona la sesión y el miembro para comprobar los cupos y su reserva actual.",
      ],
    ],
    action: "Reservar cupo",
  },
  machine: {
    steps: [
      ["name", "Equipo y ubicación", "Usa un nombre que distinga cada unidad."],
      ["acquired", "Compra", "Registra la fecha y el costo de adquisición."],
      [
        "state",
        "Mantenimiento",
        "Indica el estado actual y la próxima revisión.",
      ],
    ],
    action: "Registrar equipo",
  },
  service: {
    steps: [
      [
        "machine",
        "Equipo y estado",
        "Indica cómo queda la máquina tras la intervención.",
      ],
      [
        "cost",
        "Trabajo realizado",
        "Registra el costo, el detalle y la próxima revisión.",
      ],
    ],
    action: "Guardar mantenimiento",
  },
  settings: {
    steps: [
      ["capacity", "Aforo", "Al llegar al máximo se bloquean nuevas entradas."],
      [
        "renew_days",
        "Avisos internos",
        "Define los plazos de la campana entre 1 y 365 días.",
      ],
    ],
    action: "Guardar configuración",
  },
  user: {
    steps: [
      [
        "name",
        "Datos de acceso",
        "Crea una cuenta individual para identificar sus acciones.",
      ],
      ["role", "Rol y permisos", "Revisa qué podrá consultar esta persona."],
    ],
    action: "Crear usuario",
  },
};
const roleHelp: Row = {
  Administrador: "Administra el gimnasio, las finanzas y las cuentas.",
  Recepción: "Gestiona miembros, accesos, caja, ventas, inventario y reservas.",
  Entrenador:
    "Vincula una ficha de Entrenadores para gestionar solo sus alumnos y su agenda.",
  Quiosco: "Solo permite registrar entradas y salidas.",
};
const hints: Row = {
  code: "Código del lector",
  emergency: "Nombre y teléfono",
  hours: "Lunes a viernes, 6 a 14 h",
  specialty: "Fuerza, movilidad…",
  reason: "Describe el motivo",
  family_members: "Documentos separados por comas",
  password: "Mínimo 10 caracteres",
  promo: "Escribe el código",
  service: "Revisión, reparación o cambio de piezas",
  progress: "Observaciones de la sesión",
};
const names: Row = {
  member: {
    code: "Código QR o RFID",
    name: "Nombre completo",
    photo: "Foto · máx. 1,5 MB",
    file: "PDF · máx. 1,5 MB",
  },
  promo: {
    code: "Código promocional",
    kind: "Tipo de descuento",
    max: "Usos máximos (0 sin límite)",
  },
  plan: {
    name: "Nombre del plan",
    family_limit: "Personas (1 individual, hasta 12)",
    limit: "Visitas máximas",
  },
  subscribe: {
    family_members: "Documentos de familiares",
    discount: "Descuento adicional ($)",
    paid: "Pago de hoy ($)",
  },
  movement: { name: "Concepto" },
  session: { name: "Actividad" },
  stock: { method: "Pago de compra", cost: "Costo por unidad ($)" },
  product: { price: "Precio de venta ($)", cost: "Costo unitario ($)" },
  user: { name: "Usuario" },
  class: { capacity: "Cupos disponibles" },
  settings: {
    capacity: "Máximo de personas dentro",
    renew_days: "Días de aviso antes de vencer",
    idle_days: "Días sin asistir para generar aviso",
  },
};
const money = (value: number) => "$" + value.toLocaleString("es-CO");
export function GuidedForm({
  op,
  base,
  fields,
  labels,
  options,
  numbers,
  list,
  shift,
  today,
  busy,
  error,
  submit,
  close,
  clear,
}: {
  op: string;
  base: Row;
  fields: string;
  labels: Row;
  options: Row;
  numbers: string[];
  list: (k: string) => Row[];
  shift?: Row;
  today: string;
  busy: boolean;
  error: string;
  submit: FormEventHandler<HTMLFormElement>;
  close: () => void;
  clear: () => void;
}) {
  const guide = guides[op],
    edit = base.kind === op;
  const [values, setValues] = useState<Row>(() => ({
    qty: 1,
    duration: 60,
    weeks: 1,
    measured: today,
    limit: 0,
    family_limit: 1,
    min: 0,
    cost: 0,
    max: 0,
    paid: 0,
    discount: 0,
    ...base,
    ...(op === "plan" ? { family_limit: base.family_limit ?? 1 } : {}),
    ...(op === "promo"
      ? { kind: base.discount_kind || "", value: base.discount_value ?? "" }
      : {}),
  }));
  const picked = (key: string) =>
    list(key).find((x) => x.id === Number(values[key]));
  const plan = picked("plan"),
    product = picked("product"),
    session = picked("class"),
    member = picked("member");
  const family = plan?.family_limit > 1;
  const summary: [string, string][] = [];
  let fullPayment = 0,
    warning = "",
    note = "",
    action = edit ? "Guardar cambios" : guide.action,
    danger = op === "cancel";
  const add = (key: string, val: string) => summary.push([key, val]);
  const qty = Number(values.qty),
    amount = Number(values.amount || 0);
  const cashRequired =
    ["movement", "reverse", "pay"].includes(op) ||
    (op === "stock" && values.type === "Entrada" && !!values.method) ||
    (op === "subscribe" && Number(values.paid) > 0);
  if (op === "subscribe") {
    note = shift
      ? "Puedes abonar el saldo después desde el perfil del titular."
      : "Caja cerrada. Para dejar el total pendiente, registra un pago de $0.";
    if (plan) {
      const code = String(values.promo || "")
        .trim()
        .toUpperCase();
      const promo = list("promo").find(
        (p) => p.code.trim().toUpperCase() === code,
      );
      if (
        code &&
        (!promo ||
          (promo.member && promo.member !== Number(values.member)) ||
          (promo.expires && promo.expires < today) ||
          (promo.max > 0 && promo.uses >= promo.max))
      )
        warning = "Código inválido, vencido o agotado.";
      const saving =
        promo && !warning
          ? promo.discount_kind === "Porcentaje"
            ? Math.floor((plan.price * promo.discount_value) / 100)
            : promo.discount_value
          : 0;
      const total = Math.max(0, plan.price - saving - Number(values.discount));
      fullPayment = total;
      add(plan.name, money(plan.price));
      add("Total con descuentos", money(total));
      add("Saldo pendiente", money(Math.max(0, total - values.paid)));
      if (promo?.extra && !warning)
        note = "El cupón añade " + promo.extra + " días a la vigencia. " + note;
      if (values.paid > total)
        warning = "El pago supera el total de la membresía.";
      if (family)
        note =
          "Incluye al titular y hasta " +
          (plan.family_limit - 1) +
          " familiares registrados. El límite de visitas es compartido. " +
          note;
    } else add("Resumen del plan", "Elige un plan");
  }
  if (op === "reverse") {
    add("Movimiento", base.name);
    add("Contrapartida", money(-base.amount));
    add("Medio", base.method);
    danger = true;
  }
  if (op === "stock" && product) {
    const after = product.qty + (values.type === "Salida" ? -qty : qty);
    add("Existencias actuales", String(product.qty));
    add("Después del ajuste", values.type ? String(after) : "—");
    if (values.type === "Entrada") {
      add("Costo del lote", money(qty * Number(values.cost)));
      note = values.method
        ? "El pago se descontará de caja como compra de inventario."
        : "Sin medio de pago solo se actualizan existencias. Elige un medio si pagas la compra desde caja.";
    } else if (values.type === "Salida") {
      const batch = product.lots.find(
        (x: Row) => String(x.number) === values.number,
      );
      if (batch && qty > batch.qty)
        warning = "La cantidad supera el saldo del lote.";
      note =
        "Para retirar unidades vencidas o dañadas, selecciona su lote. Este ajuste no mueve dinero.";
    }
    if (values.type && after < 0)
      warning = "La salida supera las existencias disponibles.";
  }
  if (op === "product" && !edit)
    note =
      "Después de guardar, usa Ajustar existencias para ingresar las primeras unidades.";
  if (op === "close" && shift) {
    const cash = list("payment")
      .filter((p) => p.shift === shift.id && p.method === "Efectivo")
      .reduce((a, p) => a + p.amount, 0);
    const expected = shift.opening + cash;
    add("Fondo inicial", money(shift.opening));
    add("Efectivo esperado", money(expected));
    add("Diferencia", values.actual ? money(values.actual - expected) : "—");
  }
  if (op === "pay" || op === "cancel") {
    fullPayment = base.price - base.paid;
    add("Titular", member?.name);
    add("Plan", base.name);
    add(
      op === "pay" ? "Saldo tras el abono" : "Saldo actual",
      money(Math.max(0, base.price - base.paid - amount)),
    );
    if (amount > base.price - base.paid)
      warning = "El abono supera el saldo pendiente.";
  }
  if (op === "reserve" && session) {
    const booked = list("reserve").filter(
      (r) => r.class === session.id && !r.cancelled,
    );
    danger = booked.some((r) => r.member === member?.id);
    add(
      "Cupos libres",
      String(session.capacity - session.occupancy) + " de " + session.capacity,
    );
    add(
      "Reserva",
      !member ? "Elige un miembro" : danger ? "Ya registrada" : "Sin reserva",
    );
    if (danger) {
      action = "Cancelar reserva";
      note = "Este miembro ya tiene un cupo. Si confirmas, quedará libre.";
    } else if (session.occupancy >= session.capacity) {
      action = "Unirse a la lista de espera";
      note =
        "Clase llena. Los cupos se reasignan por orden de inscripción. En espera · " +
        session.waiting;
    }
  }
  if (op === "session" || op === "class") {
    const trainer = picked("trainer");
    note =
      (trainer?.hours
        ? "Horario de referencia · " + trainer.hours + ". "
        : "") +
      "Una semana crea una sesión. Elige hasta 12 para repetir el mismo día y hora.";
  }
  if (op === "link") note = "Cuenta · " + base.name;
  if (op === "user") note = roleHelp[values.role] || "";
  if (cashRequired && !shift)
    warning = "Abre un turno en Caja antes de registrar un cobro o movimiento.";
  const single = guide.steps.length === 1;
  const [focused, focus] = useState("");
  const currentStep = guide.steps.reduce(
    (previous, [key], i) =>
      fields.split(" ").findIndex((f) => f.replace("?", "") === key) <=
      fields.split(" ").findIndex((f) => f.replace("?", "") === focused)
        ? i
        : previous,
    0,
  );
  return (
    <form
      className="flow"
      onFocus={(e) => {
        const k = e.target
          .closest("label")
          ?.querySelector("[name]")
          ?.getAttribute("name");
        if (k) focus(k);
      }}
      onSubmit={(e) => {
        if (warning) e.preventDefault();
        else submit(e);
      }}
    >
      {single ? (
        <div className={"modal-note " + (danger ? "caution" : "")}>
          <Info />
          {guide.steps[0][2]}
        </div>
      ) : (
        <div
          className="guided-intro"
          style={{
            gridTemplateColumns: "repeat(" + guide.steps.length + ", 1fr)",
          }}
        >
          {guide.steps.map(([key, title, help], i) => (
            <button
              type="button"
              className="guided-step"
              data-current={i === currentStep}
              key={key}
              onClick={(e) => {
                const el = e.currentTarget.form?.elements.namedItem(
                  key,
                ) as HTMLElement;
                const target = el
                  ?.closest("label")
                  ?.querySelector<HTMLElement>(
                    "input:not([type=hidden]),textarea,select",
                  );
                target?.focus();
                target?.scrollIntoView({ block: "nearest" });
              }}
            >
              <b>{i + 1}</b>
              <span>
                <strong>{title}</strong>
                <small>{help}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="fields">
        {fields.split(" ").map((field) => {
          const k = field.replace("?", ""),
            optional = field.endsWith("?");
          if (
            (op === "stock" &&
              (k === "number"
                ? values.type !== "Salida"
                : ["lot", "cost", "expires", "method", "supplier_id"].includes(
                    k,
                  ) && values.type !== "Entrada")) ||
            (k === "family_members" && !family) ||
            (op === "subscribe" && k === "method" && !Number(values.paid)) ||
            (op === "user" &&
              k === "trainer" &&
              values.role !== "Entrenador") ||
            (k === "physical" &&
              !["Administrador", "Entrenador"].includes(values.role))
          )
            return null;
          const related = [
            "member",
            "plan",
            "trainer",
            "class",
            "machine",
            "product",
          ].includes(k);
          const choices =
            k === "supplier_id"
              ? list("supplier")
              : k === "number"
                ? (product?.lots || []).map((b: Row) => ({
                    id: String(b.number),
                    name:
                      b.lot +
                      " · " +
                      b.qty +
                      " uds. · " +
                      (b.expires || "Sin vencimiento"),
                  }))
                : related
                  ? list(k).filter((x) =>
                      k === "class"
                        ? !x.cancelled
                        : k === "member" && op === "session"
                          ? x.trainer === base.trainer
                          : true,
                    )
                  : k === "type"
                    ? op === "stock"
                      ? ["Entrada", "Salida"]
                      : ["Ingreso", "Egreso"]
                    : options[k];
          const type =
            k === "physical"
              ? "checkbox"
              : ["file", "photo"].includes(k)
                ? "file"
                : numbers.includes(k)
                  ? "number"
                  : ["expires", "acquired", "next", "measured"].includes(k)
                    ? "date"
                    : k === "date"
                      ? "datetime-local"
                      : ["email", "password"].includes(k)
                        ? k
                        : "text";
          const caption =
            k === "value"
              ? values.kind === "Porcentaje"
                ? "Descuento (%)"
                : "Descuento ($)"
              : names[op]?.[k] || labels[k];
          const props = {
            name: k,
            required: !optional,
            defaultChecked: k === "physical" ? !!base.physical : undefined,
            value:
              type === "file" || type === "checkbox"
                ? undefined
                : (values[k] ?? ""),
            onChange: (
              e: React.ChangeEvent<
                HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
              >,
            ) => {
              clear();
              const val = e.currentTarget.value;
              if (op === "stock" && k === "product") {
                const p = list("product").find((x) => x.id === Number(val));
                setValues({
                  ...values,
                  product: val,
                  cost: p?.cost ?? 0,
                  supplier_id: p?.supplier_id || "",
                  expires: p?.expires || "",
                  number: "",
                  lot: "",
                });
              } else setValues({ ...values, [k]: val });
            },
          };
          const wide =
            (["details", "physical", "family_members", "reason"].includes(k) &&
              op !== "stock") ||
            fields.split(" ").length === 1 ||
            (op === "user" && k === "role") ||
            (op === "settings" && k === "capacity");
          return (
            <label
              key={k}
              className={
                (wide ? "span-all " : "") +
                (type === "checkbox" ? "permission" : "")
              }
            >
              <span>
                {caption}
                {optional && type !== "checkbox" && <small>Opcional</small>}
              </span>
              {(op === "subscribe" && k === "paid") ||
              (op === "pay" && k === "amount") ? (
                <div className="pay-input">
                  <input
                    {...props}
                    type="number"
                    min={op === "pay" ? 1 : 0}
                    step="1"
                  />
                  <button
                    type="button"
                    disabled={
                      !shift ||
                      !fullPayment ||
                      Number(values[k]) === fullPayment
                    }
                    onClick={() => {
                      clear();
                      setValues({ ...values, [k]: String(fullPayment) });
                    }}
                  >
                    Pago total
                  </button>
                </div>
              ) : related &&
                choices.length > 8 &&
                ["member", "class", "trainer", "machine"].includes(k) ? (
                <ChoiceSearch
                  items={choices}
                  caption={caption}
                  value={values[k]}
                  name={k}
                  required={!optional}
                  onChange={(id) => {
                    clear();
                    setValues({ ...values, [k]: id });
                  }}
                />
              ) : choices ? (
                <select {...props}>
                  <option value="">
                    {op === "stock" && k === "method"
                      ? "Sin pago desde caja"
                      : k === "supplier_id"
                        ? op === "stock"
                          ? "Usar proveedor del producto"
                          : base.supplier && !base.supplier_id
                            ? base.supplier
                            : "Sin proveedor"
                        : related && !choices.length
                          ? "Sin registros disponibles"
                          : "Seleccionar"}
                  </option>
                  {choices.map((a: any) => (
                    <option key={a.id || a} value={a.id || a}>
                      {a.name || a}
                      {k === "product" || k === "plan"
                        ? " · " + money(a.price)
                        : k === "member" && a.doc
                          ? " · " + a.doc
                          : k === "class"
                            ? " · " + a.date.replace("T", " ")
                            : ""}
                    </option>
                  ))}
                </select>
              ) : type === "file" ? (
                <span className="attach-file">
                  <b>Elegir {k === "photo" ? "foto" : "PDF"}</b>
                  <small>
                    {String(values[k] || "")
                      .split(/[\\/]/)
                      .pop() || "Sin archivo"}
                  </small>
                  <input
                    {...props}
                    type="file"
                    accept={
                      k === "photo"
                        ? "image/png,image/jpeg,image/webp"
                        : "application/pdf"
                    }
                  />
                </span>
              ) : ["details", "notes", "benefits"].includes(k) ||
                op === "cancel" ? (
                <textarea
                  {...props}
                  rows={2}
                  placeholder={k === "details" ? hints[op] : hints[k]}
                />
              ) : (
                <input
                  {...props}
                  type={type}
                  min={
                    k === "duration"
                      ? 5
                      : type === "number"
                        ? [
                            "weeks",
                            "days",
                            "family_limit",
                            "qty",
                            "amount",
                            "capacity",
                            "renew_days",
                            "idle_days",
                            "value",
                          ].includes(k)
                          ? 1
                          : 0
                        : undefined
                  }
                  max={
                    k === "measured"
                      ? today
                      : k === "duration"
                        ? 480
                        : k === "weeks"
                          ? 12
                          : k === "fat"
                            ? 100
                            : ["renew_days", "idle_days"].includes(k)
                              ? 365
                              : k === "family_limit"
                                ? 12
                                : k === "value" && values.kind === "Porcentaje"
                                  ? 100
                                  : k === "discount"
                                    ? plan?.price
                                    : undefined
                  }
                  step={op === "progress" ? 0.1 : undefined}
                  minLength={k === "password" ? 10 : undefined}
                  placeholder={
                    k === "code" && op === "promo"
                      ? "Código único"
                      : hints[k] ||
                        (
                          {
                            phone: "Número de contacto",
                            email: "nombre@correo.com",
                            doc: "Número de documento",
                            name:
                              op === "member"
                                ? "Nombres y apellidos"
                                : undefined,
                          } as Row
                        )[k]
                  }
                />
              )}
            </label>
          );
        })}
      </div>
      {note && (
        <div className="modal-note">
          <Info />
          {note}
        </div>
      )}
      {!!summary.length && (
        <div className="selection-summary" aria-live="polite">
          {summary.map(([title, value]) => (
            <div key={title}>
              <small>{title}</small>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      )}
      {(error || warning) && (
        <p role="alert" className="error">
          {error || warning}
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn" onClick={close}>
          {danger ? "Volver" : "Cancelar"}
        </button>
        <button
          type="submit"
          className={"btn primary " + (danger ? "danger" : "")}
          disabled={busy || !!warning}
        >
          {busy ? "Guardando…" : action}
          {danger ? <AlertTriangle /> : edit ? <Check /> : <ArrowRight />}
        </button>
      </div>
    </form>
  );
}
