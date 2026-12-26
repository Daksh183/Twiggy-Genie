import React, { useState, useEffect } from "react";
import { api } from "./api";
export function Invite({
  active,
  reload,
}: {
  active: boolean;
  reload: () => Promise<void>;
}) {
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  async function invite(revoke: boolean) {
    try {
      const result = await api("group/invite", { revoke });
      setLink(
        revoke
          ? ""
          : location.origin + "/#group=" + result.owner + "." + result.key,
      );
      await reload();
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => {
    if (!active) {
      setLink("");
      return;
    }
    const task = setInterval(
      () => reload().catch(() => setError("Reload to check group changes.")),
      4500,
    );
    return () => clearInterval(task);
  }, [active]);
  return (
    <div className="invite">
      <button className="plain" onClick={() => invite(false)}>
        {active ? "Replace invite link" : "Invite friends"}
      </button>
      {active && (
        <>
          <p>
            Anyone with this link can add food here for 30 minutes. Only you can
            check out.
          </p>
          {link && (
            <input
              aria-label="Group invite link"
              value={link}
              readOnly
              onFocus={(e) => e.target.select()}
            />
          )}
          <button className="plain" onClick={() => invite(true)}>
            End sharing
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function Group() {
  const [owner, key] = location.hash.slice(7).split(".");
  const [menu, setMenu] = useState<any>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [avoid, setAvoid] = useState<string[]>([]);
  const [vegetarian, setVegetarian] = useState(false);
  const [count, setCount] = useState(1);
  const version = React.useRef(0);
  async function request(dish_id?: string) {
    const seq = ++version.current;
    if (dish_id) setBusy(true);
    try {
      const data = await api("group/join", {
        owner,
        key,
        dish_id,
        quantity: count,
        avoid,
        vegetarian,
      });
      if (seq !== version.current && !dish_id) return;
      setMenu(data);
      setError("");
      if (dish_id) setNotice("Added to the shared cart.");
    } catch (e: any) {
      if (!dish_id) setMenu(undefined);
      setError(e.message);
    } finally {
      if (dish_id) setBusy(false);
    }
  }
  useEffect(() => {
    if (busy) return;
    request();
    const timer = setInterval(() => request(), 5000);
    return () => clearInterval(timer);
  }, [avoid, vegetarian, busy]);
  return (
    <main>
      <header>
        <div className="brand">Twiggy Genie</div>
        <a href="/">Leave group</a>
      </header>
      {error && <p role="alert">{error}</p>}
      {menu && (
        <article>
          <section className="thread">
            <h2>{menu.restaurant}</h2>
            <p>
              This shared menu follows the host’s food restrictions. Check
              allergens before adding your own dish.
            </p>
            <details className="guest-filters">
              <summary>
                My food restrictions{" "}
                {avoid.length ? "(" + avoid.length + " excluded)" : ""}
              </summary>
              <p>
                Filters apply to your additions. The host’s restrictions always
                apply.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={vegetarian}
                  onChange={(e) => setVegetarian(e.target.checked)}
                />{" "}
                Vegetarian only
              </label>
              <fieldset>
                <legend>Exclude listed allergens</legend>
                {menu.allergen_options?.map((x: string) => (
                  <label key={x}>
                    <input
                      type="checkbox"
                      checked={avoid.includes(x)}
                      onChange={(e) =>
                        setAvoid(
                          e.target.checked
                            ? [...avoid, x]
                            : avoid.filter((a) => a !== x),
                        )
                      }
                    />
                    {x.replaceAll("_", " ")}
                  </label>
                ))}
              </fieldset>
              <label>
                Servings per addition{" "}
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            </details>
            <input
              placeholder="Search menu"
              aria-label="Search menu"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div role="status">{notice}</div>
            {menu.dishes
              .filter(
                (d: any) =>
                  (!vegetarian || d.veg_type === "veg") &&
                  !d.allergens.some((x: string) => avoid.includes(x)) &&
                  d.name.toLowerCase().includes(search.toLowerCase()),
              )
              .map((d: any) => (
                <button
                  className="dish"
                  key={d.id}
                  disabled={busy || !!error}
                  onClick={() => request(d.id)}
                >
                  <strong>
                    + {count > 1 ? count + " × " : ""}
                    {d.name} · ₹{d.price * count}
                  </strong>
                  <small>
                    {d.veg_type} ·{" "}
                    {d.allergens.join(", ") || "No listed allergens"}
                  </small>
                </button>
              ))}
          </section>
          <aside>
            <h2>Group cart</h2>
            {menu.items.map((x: any, i: number) => (
              <p key={i}>
                {x.quantity} × {x.name} · ₹{x.subtotal}
              </p>
            ))}
            <h3>₹{menu.total}</h3>
          </aside>
        </article>
      )}
    </main>
  );
}
