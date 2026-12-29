import { useState } from "react";
import { Plus, Minus, ShoppingCart, Undo2, Search, Trash2 } from "lucide-react";
type Row = Record<string, any>;
const money = (x: number) => "$" + x.toLocaleString("es-CO");
export function Checkout({
  source,
  products,
  members,
  methods,
  open,
  busy,
  error,
  run,
  close,
  clear,
}: {
  source?: Row;
  products: Row[];
  members: Row[];
  methods: string[];
  open: boolean;
  busy: boolean;
  error: string;
  run: (op: string, v: Row) => void;
  close: () => void;
  clear: () => void;
}) {
  const [query, setQuery] = useState(""),
    [counts, setCounts] = useState<Record<number, number>>({}),
    [method, setMethod] = useState(source?.method || methods[0]),
    [cash, setCash] = useState("");
  const items: Row[] = source
    ? source.lines
        .map((l: Row, index: number) => ({
          ...l,
          id: index,
          available: l.qty - l.returned,
        }))
        .filter((x: Row) => x.available > 0)
    : products;
  const chosen = items.filter((x) => counts[x.id] > 0);
  const total = chosen.reduce((a, x) => a + counts[x.id] * x.price, 0);
  const units = chosen.reduce((a, x) => a + counts[x.id], 0);
  const change = Number(cash) - total;
  const showCash = !source && method === "Efectivo";
  function set(x: Row, num: number) {
    clear();
    setCounts({ ...counts, [x.id]: Math.max(0, Math.min(num, x.available)) });
  }
  const filtered = items.filter((x) =>
    x.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function counter(x: Row) {
    const qty = counts[x.id] || 0;
    return (
      <div className="counter">
        <button
          type="button"
          aria-label={"Restar " + x.name}
          disabled={!qty}
          onClick={() => set(x, qty - 1)}
        >
          <Minus />
        </button>
        <input
          aria-label={"Cantidad de " + x.name}
          type="number"
          min="0"
          max={x.available}
          value={qty || ""}
          placeholder="0"
          onChange={(e) => set(x, Number(e.target.value))}
        />
        <button
          type="button"
          aria-label={"Sumar " + x.name}
          disabled={qty >= x.available}
          onClick={() => set(x, qty + 1)}
        >
          <Plus />
        </button>
      </div>
    );
  }
  return (
    <form
      className="checkout"
      onSubmit={(e) => {
        e.preventDefault();
        const details = Object.fromEntries(new FormData(e.currentTarget));
        if (!total || !open || busy) return;
        run(source ? "refund" : "sale", {
          id: source?.id,
          member: Number(details.member || 0),
          method,
          received: showCash && cash ? Number(cash) : undefined,
          reason: details.reason,
          restock: details.destination === "yes",
          lines: chosen.map((x) => ({
            ...(source ? { index: x.id } : { product: x.id, price: x.price }),
            qty: counts[x.id],
          })),
        });
      }}
    >
      <div className="catalog">
        {source ? (
          <>
            <h3>
              Venta #{source.id} · {money(source.amount)}
            </h3>
            <p>Indica cuántas unidades vas a recibir de cada lote.</p>
          </>
        ) : (
          <label className="lookup">
            <Search />
            <input
              placeholder="Buscar producto"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (filtered.length === 1)
                    set(filtered[0], (counts[filtered[0].id] || 0) + 1);
                }
              }}
            />
          </label>
        )}
        <div className="shelf">
          {filtered.map((x) =>
            source ? (
              <div className="cartline" key={x.id}>
                <div>
                  <b>
                    {x.name} · {money(x.price)}
                  </b>
                  <small>
                    {x.batch.lot} · {x.available} por devolver
                  </small>
                </div>
                {counter(x)}
              </div>
            ) : (
              <button
                type="button"
                key={x.id}
                className="catalog-item"
                disabled={(counts[x.id] || 0) >= x.available}
                onClick={() => set(x, (counts[x.id] || 0) + 1)}
              >
                <span>
                  <b>{x.name}</b>
                  <small>
                    {x.available
                      ? x.available + " disponibles"
                      : "Sin stock vigente"}
                  </small>
                </span>
                <strong>{money(x.price)}</strong>
                <Plus />
              </button>
            ),
          )}
          {!filtered.length && (
            <p>
              {products.length
                ? "Sin resultados"
                : "Crea productos en Inventario para empezar."}
            </p>
          )}
        </div>
      </div>
      <div className="basket">
        <h3>
          {source ? <Undo2 /> : <ShoppingCart />}
          {source ? "Devolución" : "Carrito"} · {units}{" "}
          {units === 1 ? "ud." : "uds."}
        </h3>
        {!source && (
          <div className="cart-items">
            {!chosen.length && (
              <p>
                Selecciona productos del catálogo para añadirlos al carrito.
              </p>
            )}
            {chosen.map((x) => (
              <div key={x.id} className="cartline">
                <div>
                  <b>{x.name}</b>
                  <small>{money(x.price * counts[x.id])}</small>
                </div>
                {counter(x)}
                <button
                  type="button"
                  title={"Quitar " + x.name}
                  onClick={() => set(x, 0)}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
        )}
        {source ? (
          <>
            <label>
              Destino de los productos
              <select name="destination" required defaultValue="">
                <option value="">Seleccionar</option>
                <option value="yes">Reintegrar al lote original</option>
                <option value="no">Descartar por daño o pérdida</option>
              </select>
            </label>
            <label>
              Motivo
              <input
                name="reason"
                required
                placeholder="Explica la devolución"
              />
            </label>
            <small>
              Se devuelve por {method.toLowerCase()} en el turno actual. El
              descarte conserva el costo de la mercancía.
            </small>
          </>
        ) : (
          <>
            <label>
              Miembro
              <select name="member">
                <option value="">Venta sin asociar</option>
                {members.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.name} · {m.doc}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Medio de pago
              <select
                name="method"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                {methods.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            {showCash && (
              <label>
                Efectivo recibido
                <input
                  type="number"
                  value={cash}
                  min={total}
                  onChange={(e) => setCash(e.target.value)}
                  placeholder="Importe exacto"
                />
              </label>
            )}
            {showCash && cash && (
              <div className="row">
                {change < 0 ? "Falta" : "Cambio"}
                <b>{money(Math.abs(change))}</b>
              </div>
            )}
          </>
        )}
        <div className="row grand">
          {source ? "A devolver" : "Total"}
          <strong>{money(total)}</strong>
        </div>
        {(!open || error) && (
          <div className="error">
            {!open ? "Abre un turno en Caja para continuar." : error}
          </div>
        )}
        <div className="row">
          <button className="btn" type="button" onClick={close}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={
              busy || !open || !total || !!(showCash && cash && change < 0)
            }
          >
            {source ? "Confirmar devolución" : "Cobrar venta"}
          </button>
        </div>
      </div>
    </form>
  );
}
