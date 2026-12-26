import React, { useRef, useState, useEffect } from "react";
import "./compare.css";

export type Match = {
  id: string;
  name: string;
  restaurant: string;
  restaurant_id: string;
  price: number;
  rating: number;
  eta_minutes: number;
  allergens: string[];
  veg_type: string;
};
export type SearchPanel = { ref: string; dishes: Match[] };
export type Gap = {
  limit: number;
  minimum: number;
  quantity: number;
  broaden: boolean;
  example: string;
  restaurant: string;
};

const money = (n: number) => "₹" + n.toLocaleString("en-IN");
function Lens({
  panel,
  quantity,
  busy,
  pick,
  close,
}: {
  panel: SearchPanel;
  quantity: number;
  busy: boolean;
  pick: (dish: Match) => void;
  close: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const dishes = panel.dishes;
  const lastPrice = Math.max(...dishes.map((d) => d.price * quantity));
  const lastEta = Math.max(...dishes.map((d) => d.eta_minutes));
  const [cap, setCap] = useState(lastPrice);
  const [eta, setEta] = useState(lastEta);
  const [sort, setSort] = useState<"Rating" | "Price" | "Speed">("Rating");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(dishes[0].id);
  const [onlyVeg, setOnlyVeg] = useState(false);
  useEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const ranked = dishes
    .filter(
      (d) =>
        (!onlyVeg || d.veg_type === "veg") &&
        d.price * quantity <= cap &&
        d.eta_minutes <= eta,
    )
    .sort(
      (a, b) =>
        (sort === "Speed"
          ? a.eta_minutes - b.eta_minutes
          : sort === "Price"
            ? a.price - b.price
            : 0) ||
        b.rating - a.rating ||
        a.price - b.price ||
        a.eta_minutes - b.eta_minutes,
    );
  const active = ranked.find((d) => d.id === selected) ?? ranked[0];
  const start = page * 4;
  const rows = ranked.slice(start, start + 4);
  const cheapest = Math.min(...ranked.map((d) => d.price * quantity));
  const fastest = Math.min(...ranked.map((d) => d.eta_minutes));
  function reset() {
    setPage(0);
    setSelected("");
  }
  return (
    <dialog
      className="lens"
      ref={box}
      aria-labelledby="lens-title"
      onCancel={close}
    >
      <div className="lens-top">
        <div>
          <small>Genie · Menu comparison</small>
          <h2 id="lens-title">Compare your options</h2>
        </div>
        <button onClick={close} aria-label="Close comparison">
          ×
        </button>
      </div>
      <div className="lens-inner">
        <div className="lens-sliders">
          <label>
            Limit for {quantity} {quantity === 1 ? "serving" : "servings"}{" "}
            <b>{money(cap)}</b>
            <input
              aria-label="Comparison budget"
              type="range"
              min={0}
              max={lastPrice}
              value={cap}
              onChange={(e) => {
                setCap(+e.target.value);
                reset();
              }}
            />
          </label>
          <label>
            Delivery within <b>{eta} min</b>
            <input
              aria-label="Comparison delivery time"
              type="range"
              min={1}
              max={lastEta}
              value={eta}
              onChange={(e) => {
                setEta(+e.target.value);
                reset();
              }}
            />
          </label>
        </div>
        <div className="lens-sort">
          <div>
            {(["Rating", "Price", "Speed"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={sort === k}
                onClick={() => {
                  setSort(k);
                  reset();
                }}
              >
                {k}
              </button>
            ))}
          </div>
          <label>
            <input
              type="checkbox"
              checked={onlyVeg}
              onChange={(e) => {
                setOnlyVeg(e.target.checked);
                reset();
              }}
            />{" "}
            Veg only
          </label>
        </div>
        <div className="lens-count" role="status">
          <b>
            {ranked.length} of {dishes.length} offers
          </b>{" "}
          · {new Set(ranked.map((d) => d.restaurant_id)).size} restaurants
        </div>
        {active ? (
          <>
            <div className="lens-results">
              {rows.map((d) => (
                <button
                  key={d.id}
                  aria-pressed={d.id === active.id}
                  className="lens-row"
                  onClick={() => setSelected(d.id)}
                >
                  <span>
                    <strong>{d.name}</strong>
                    <small>
                      {d.restaurant} · ★ {d.rating}
                    </small>
                  </span>
                  <span className="lens-stat">
                    {money(d.price * quantity)}
                    <i>
                      <span
                        style={{
                          width: (100 * d.price * quantity) / lastPrice + "%",
                        }}
                      />
                    </i>
                  </span>
                  <span className="lens-stat">
                    {d.eta_minutes} min
                    <i>
                      <span
                        style={{ width: (100 * d.eta_minutes) / lastEta + "%" }}
                      />
                    </i>
                  </span>
                </button>
              ))}
            </div>
            {ranked.length > 4 && (
              <div className="lens-pager">
                <button
                  disabled={!page}
                  onClick={() => {
                    setPage(page - 1);
                    setSelected(ranked[start - 4].id);
                  }}
                >
                  Previous
                </button>
                <span>
                  {start + 1}–{start + rows.length} of {ranked.length}
                </span>
                <button
                  disabled={start + 4 >= ranked.length}
                  onClick={() => {
                    setPage(page + 1);
                    setSelected(ranked[start + 4].id);
                  }}
                >
                  Next
                </button>
              </div>
            )}
            <div className="lens-detail" aria-live="polite">
              <div>
                <strong>{active.name}</strong> · {active.restaurant}
              </div>
              <p>
                {active.price * quantity === cheapest
                  ? "Lowest price"
                  : money(active.price * quantity - cheapest) +
                    " above the cheapest"}{" "}
                ·{" "}
                {active.eta_minutes === fastest
                  ? "Fastest ETA"
                  : active.eta_minutes - fastest + " min behind the fastest"}
              </p>
              <small>
                {active.veg_type} ·{" "}
                {active.allergens.length
                  ? "Contains " + active.allergens.join(", ")
                  : "No listed allergens"}
              </small>
            </div>
          </>
        ) : (
          <div className="lens-none">
            <strong>No dishes fit both limits.</strong>
            <p>
              Try more time or a higher amount. Your diet and allergy filters
              still apply.
            </p>
            <button
              onClick={() => {
                setCap(lastPrice);
                setEta(lastEta);
                setOnlyVeg(false);
                reset();
              }}
            >
              Restore search results
            </button>
          </div>
        )}
      </div>
      <div className="lens-end">
        <span>Cart unchanged until you add a dish.</span>
        <button
          className="primary"
          disabled={busy || !active}
          onClick={() => pick(active)}
        >
          {active
            ? "Add to cart · " + money(active.price * quantity)
            : "Add to cart"}
        </button>
      </div>
    </dialog>
  );
}
export function Compare({
  panel,
  quantity,
  busy,
  send,
}: {
  panel: SearchPanel;
  quantity: number;
  busy: boolean;
  send: (text: string, label?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="compare-open"
        disabled={busy}
        onClick={() => setOpen(true)}
      >
        Compare {panel.dishes.length} offers <span>Price, time & rating →</span>
      </button>
      {open && (
        <Lens
          panel={panel}
          quantity={quantity}
          busy={busy}
          close={() => setOpen(false)}
          pick={(d) => {
            setOpen(false);
            send(
              "pick match " + panel.ref + " " + d.id,
              "Add " +
                quantity +
                " × " +
                d.name +
                " from " +
                d.restaurant +
                " · " +
                money(d.price * quantity),
            );
          }}
        />
      )}
    </>
  );
}
export function BudgetGap({
  gap,
  send,
  busy,
}: {
  gap: Gap;
  send: (text: string) => void;
  busy: boolean;
}) {
  return (
    <div className="price-gap">
      <div className="row">
        <strong>
          {gap.broaden
            ? "Lowest total for other dishes"
            : "Lowest matching total"}
        </strong>
        <b>{money(gap.minimum)}</b>
      </div>
      <div>
        {gap.quantity} × {gap.example} · {gap.restaurant}
      </div>
      <div className="gap-scale" aria-hidden="true">
        <div style={{ width: (100 * gap.limit) / gap.minimum + "%" }} />
      </div>
      <div className="row">
        <span>Limit {money(gap.limit)}</span>
        <b>{money(gap.minimum - gap.limit)} short</b>
      </div>
      <button disabled={busy} onClick={() => send("up to " + gap.minimum)}>
        Search {gap.broaden ? "other dishes " : ""}up to {money(gap.minimum)}
      </button>
    </div>
  );
}
export function splitTotal(amount: number, count: number) {
  const each = Math.floor(amount / count),
    extra = amount % count;
  return Array.from({ length: count }, (_, i) => each + Number(i < extra));
}
export function BillSplit({ total }: { total: number }) {
  const [people, setPeople] = useState(2);
  const shares = splitTotal(total, people);
  return (
    <details className="bill-split">
      <summary>Split the bill</summary>
      <div className="row">
        <label htmlFor="split-people">People</label>
        <select
          id="split-people"
          value={people}
          onChange={(e) => setPeople(+e.target.value)}
        >
          {Array.from({ length: 11 }, (_, i) => (
            <option key={i} value={i + 2}>
              {i + 2}
            </option>
          ))}
        </select>
      </div>
      <div className="share-pills" aria-live="polite">
        {shares.map((x, i) => (
          <span key={i}>
            #{i + 1} <b>{money(x)}</b>
          </span>
        ))}
      </div>
      <small>
        Equal split rounded to whole rupees. The host checks out for{" "}
        {money(total)}.
      </small>
    </details>
  );
}
