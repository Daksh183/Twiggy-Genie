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
  async function request(dish_id?: string) {
    if (dish_id) setBusy(true);
    try {
      const data = await api("group/join", { owner, key, dish_id });
      setMenu(data);
      setError("");
      if (dish_id) setNotice("Added to the shared cart.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      if (dish_id) setBusy(false);
    }
  }
  useEffect(() => {
    request();
    const timer = setInterval(() => request(), 5000);
    return () => clearInterval(timer);
  }, []);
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
            <input
              placeholder="Search menu"
              aria-label="Search menu"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div role="status">{notice}</div>
            {menu.dishes
              .filter((d: any) =>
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
                    + {d.name} · ₹{d.price}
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
