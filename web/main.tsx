import {
  BillSplit,
  Compare,
  BudgetGap,
  type SearchPanel,
  type Gap,
} from "./Compare";
import { mealAt } from "../contracts/preferences";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { api, chat } from "./api";
import { Group, Invite } from "./Group";
import { Account } from "./Account";
import "./styles.css";
type Message = { from: string; body: string; tools?: string[] };
const statusText: Record<string, string> = {
  PLACED: "Order placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
function Order({
  initial,
  refresh,
  notify,
  fail,
}: {
  initial: any;
  refresh: () => Promise<void>;
  notify: (m: string) => void;
  fail: (s: string) => void;
}) {
  const [order, setOrder] = useState(initial);
  const [offline, setOffline] = useState(false);
  const seen = useRef(initial.status);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setOrder(initial);
  }, [initial]);
  useEffect(() => {
    if (["CANCELLED", "DELIVERED"].includes(order.status)) return;
    const source = new EventSource(
      "/api/orders/" + initial.order_id + "/events",
    );
    source.onerror = () => setOffline(true);
    source.onopen = () => setOffline(false);
    source.onmessage = (e) => {
      setOffline(false);
      const next = JSON.parse(e.data);
      if (seen.current !== next.status) {
        seen.current = next.status;
        notify(
          next.restaurant +
            " · " +
            statusText[next.status] +
            (next.remaining_minutes > 0
              ? " · " + next.remaining_minutes + " min left"
              : ""),
        );
      }
      setOrder(next);
      if (["CANCELLED", "DELIVERED"].includes(next.status)) source.close();
    };
    return () => source.close();
  }, [
    initial.order_id,
    order.status === "DELIVERED" || order.status === "CANCELLED",
  ]);
  return (
    <div className="receipt">
      {offline && (
        <small role="status">Reconnecting to delivery updates…</small>
      )}
      <div className="row">
        <strong>{order.restaurant}</strong>
        <span>₹{order.total}</span>
      </div>
      <p aria-live="polite">
        {statusText[order.status]}
        {order.remaining_minutes > 0
          ? " · " + order.remaining_minutes + " min left"
          : ""}
      </p>
      {!["CANCELLED", "DELIVERED"].includes(order.status) && (
        <ol className="journey" aria-label="Live progress">
          {[
            "PLACED",
            "ACCEPTED",
            "PREPARING",
            "OUT_FOR_DELIVERY",
            "DELIVERED",
          ].map((step, i) => (
            <li
              key={step}
              title={statusText[step]}
              aria-label={statusText[step]}
              aria-current={step === order.status ? "step" : undefined}
              className={
                i <= Object.keys(statusText).indexOf(order.status) ? "done" : ""
              }
            />
          ))}
        </ol>
      )}
      <small>
        {order.items.map((x: any) => x.quantity + " × " + x.name).join(", ")}
      </small>
      {order.can_cancel &&
        (confirm ? (
          <div className="row">
            <button
              onClick={() =>
                api("tools/cancel_order", { order_id: order.order_id })
                  .then(refresh)
                  .catch((e) => fail(e.message))
              }
            >
              Yes, cancel
            </button>
            <button onClick={() => setConfirm(false)}>Keep order</button>
          </div>
        ) : (
          <button className="plain" onClick={() => setConfirm(true)}>
            Cancel order
          </button>
        ))}
    </div>
  );
}
function App() {
  const [options, setOptions] = useState<any>();
  const [user, setUser] = useState<any>();
  const [settings, setSettings] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [comparison, setComparison] = useState<SearchPanel>();
  const [gap, setGap] = useState<Gap>();
  const [quote, setQuote] = useState<any>();
  const [warning, setWarning] = useState("");
  const [engine, setEngine] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [trace, setTrace] = useState("");
  const [error, setError] = useState("");
  const [partial, setPartial] = useState("");
  const [replacement, setReplacement] = useState(false);
  const [voice, setVoice] = useState(false);
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState("en-IN");
  const [quantity, setQuantity] = useState(1);
  const thread = useRef<HTMLDivElement>(null);
  const Recognition =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  const recognition = useRef<any>(null);
  async function refresh() {
    setUser(await api("profile"));
  }
  useEffect(() => {
    api("options")
      .then(setOptions)
      .catch((e) => setError(e.message));
    refresh().catch(() => setUser(null));
    return () => {
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [messages, suggestions, quote, error, busy, partial, trace]);
  function listen() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    setError("");
    const rec = new Recognition();
    recognition.current = rec;
    rec.lang = language;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    window.speechSynthesis?.cancel();
    rec.onresult = (e: any) => {
      if (recognition.current !== rec) return;
      const draft = e.results[0][0].transcript.trim().slice(0, 500);
      setInput(draft);
      setWarning("Review the transcript, then press Send.");
      thread.current
        ?.closest("section")
        ?.querySelector<HTMLInputElement>(".composer input")
        ?.focus();
    };
    rec.onend = () => {
      if (recognition.current === rec) setListening(false);
    };
    rec.onerror = () =>
      setError("Voice input unavailable. Type your request below.");
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      setError("Voice input couldn't start. Please type your request.");
    }
  }
  function speak(sentence: string) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const part = new SpeechSynthesisUtterance(sentence);
    part.lang = language;
    window.speechSynthesis.speak(part);
  }
  const reset = () => {
    recognition.current?.abort();
    recognition.current = null;
    setListening(false);
    window.speechSynthesis?.cancel();
    setPartial("");
    setMessages([]);
    setEngine("");
    setWarning("");
    setAdvanced(false);
    setSuggestions([]);
    setComparison(undefined);
    setGap(undefined);
    setQuote(undefined);
    setError("");
    setInput("");
  };
  async function send(text: string, label?: string) {
    if (busy || listening || !text.trim()) return;
    setBusy(true);
    setInput("");
    setMessages((x) => [...x, { from: "You", body: label ?? text }]);
    setError("");
    setSuggestions([]);
    setComparison(undefined);
    setGap(undefined);
    setQuote(undefined);
    try {
      const result = await chat(text, setTrace, setPartial);
      setReplacement(Boolean(result.replacement));
      setMessages((x) => [
        ...x,
        { from: "Genie", body: result.message, tools: result.tools },
      ]);
      setSuggestions(result.options ?? []);
      setComparison(result.comparison);
      setGap(result.budgetGap);
      setQuantity(result.quantity ?? 1);
      setQuote(result.preview);
      setAdvanced(
        result.preview?.above_2000 &&
          /confirm once more|confirm again|confirm separately/i.test(
            result.message,
          ),
      );
      setEngine(
        result.parser === "local fallback"
          ? "Local search · AI service unavailable"
          : result.parser === "gemini"
            ? "Gemini"
            : options?.model === "local"
              ? "Local search"
              : "",
      );
      setWarning("");
      if (voice)
        speak(
          [
            result.message,
            ...(result.options ?? []).map(
              (d: any) => d.name + " for " + d.price + " rupees",
            ),
          ].join(". "),
        );
    } catch (e: any) {
      setError(e.message);
    } finally {
      await refresh().catch(() => setError("Please refresh your session."));
      setBusy(false);
      setPartial("");
      setTrace("");
    }
  }
  async function change(line: any, n: number) {
    if (busy) return;
    setBusy(true);
    setQuote(undefined);
    setError("");
    try {
      await api("reset", {});
      await api("tools/add_to_cart", {
        dish_id: line.id,
        quantity: n,
        operation: "set",
        cart_version: user.cart.cart_version,
      });
      setSuggestions([]);
      setComparison(undefined);
      setGap(undefined);
    } catch (e: any) {
      setError(e.message);
    } finally {
      await refresh().catch(() => {});
      setBusy(false);
    }
  }
  async function guest(text: string) {
    if (!user)
      await api("guest", {
        city: "Bengaluru",
        diet: "veg",
        allergens: [],
      }).then(refresh);
    await send(text);
  }
  const meal = mealAt();
  const prompts = [
    "Veg under ₹400 in 45 minutes",
    "Dosa without dairy",
    "Suggest a " + meal,
    "Biryani for two",
  ];
  const cart = user?.cart;
  useEffect(() => {
    if (quote && cart && quote.cart_version !== cart.cart_version && !busy) {
      setQuote(undefined);
      setWarning(
        "The cart changed since your last preview. Review the new total before confirming.",
      );
    }
    if (!quote) return;
    const timer = setTimeout(
      () => {
        setQuote(undefined);
        setWarning(
          "The 5-minute quote expired. Review your order for an updated total.",
        );
      },
      Math.max(0, Date.parse(quote.expires_at) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [quote, cart?.cart_version, busy]);
  useEffect(() => {
    if (voice) return;
    window.speechSynthesis?.cancel();
  }, [voice]);
  return (
    <main>
      <header>
        <div className="brand">
          <span className="mark" aria-hidden="true">
            ✦
          </span>
          Twiggy Genie
        </div>
        <div className="right">
          {user ? (
            <>
              <button
                className="plain"
                disabled={busy}
                onClick={() =>
                  api("reset", {})
                    .then(reset)
                    .catch((e) => setError(e.message))
                }
              >
                New chat
              </button>
              <button onClick={() => setSettings(true)}>
                {user.profile.city} · {user.profile.diet} ▾
              </button>
            </>
          ) : (
            <button onClick={() => setSettings(true)}>Sign in</button>
          )}
        </div>
      </header>
      {settings && options && (
        <Account
          user={user}
          options={options}
          done={async () => {
            await refresh();
            reset();
            setSettings(false);
          }}
          close={() => setSettings(false)}
        />
      )}
      <article>
        <section className="chat">
          <div ref={thread} className="thread">
            {!messages.length && (
              <div className="welcome">
                <div className="illustration" aria-hidden="true">
                  <div className="steam">∿∿∿</div>
                  <div className="sticks"></div>
                  <div className="bowl"></div>
                </div>
                <h1>
                  What are you
                  <br />
                  <em>craving today?</em>
                </h1>
                <p>
                  Tell me your budget, tastes and allergies. I’ll find food that
                  fits.
                </p>
                <div className="chips">
                  {prompts.map((t) => (
                    <button
                      key={t}
                      disabled={busy || !options}
                      onClick={() => guest(t).catch((e) => setError(e.message))}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div aria-live="polite">
              {messages.map((m, i) => (
                <div key={i} className={m.from === "You" ? "mine" : "theirs"}>
                  {m.tools?.length ? (
                    <details>
                      <summary>
                        {m.tools.length} tool call
                        {m.tools.length === 1 ? "" : "s"}
                      </summary>
                      {m.tools.map((t, j) => (
                        <code key={j}>{t}</code>
                      ))}
                    </details>
                  ) : null}
                  <div className="bubble">{m.body}</div>
                  {m.from === "Genie" && "speechSynthesis" in window && (
                    <button
                      type="button"
                      className="plain replay"
                      aria-label={"Replay response " + (i + 1)}
                      onClick={() => speak(m.body)}
                    >
                      Replay
                    </button>
                  )}
                </div>
              ))}
            </div>
            {busy && partial && (
              <div className="theirs" aria-hidden="true">
                <div className="bubble">{partial}</div>
              </div>
            )}
            {engine && <small className="source">{engine}</small>}
            {gap && (
              <BudgetGap gap={gap} send={send} busy={busy || listening} />
            )}
            {comparison && suggestions.length > 0 && (
              <Compare
                key={comparison.ref}
                panel={comparison}
                quantity={quantity}
                busy={busy || listening}
                send={send}
              />
            )}
            <div className="suggestions">
              {suggestions.map((d, i) => (
                <button
                  className="dish"
                  key={d.id}
                  disabled={busy}
                  onClick={() => send("add " + (i + 1))}
                >
                  <span className="row">
                    <strong>{d.name}</strong>
                    <b>₹{d.price * quantity}</b>
                  </span>
                  <span>
                    {d.restaurant} · {d.eta_minutes} min · ★ {d.rating}
                  </span>
                  <small>
                    {d.veg_type} ·{" "}
                    {d.allergens.length
                      ? "Contains " + d.allergens.join(", ")
                      : "No listed allergens"}
                  </small>
                  <span className="plus">
                    {replacement
                      ? "Swap for " + quantity + " × ₹" + d.price
                      : quantity > 1
                        ? "Add " + quantity + " × ₹" + d.price
                        : "Add to cart"}
                  </span>
                </button>
              ))}
            </div>
            {quote && (
              <div className="review">
                <strong>
                  {quote.restaurant} · {quote.eta_minutes} min
                </strong>
                {quote.items.map((d: any) => (
                  <div key={d.id}>
                    {d.quantity} × {d.name} · ₹{d.subtotal}
                  </div>
                ))}
                <p>
                  Deliver to {quote.destination} · ₹{quote.total}
                </p>
                <BillSplit key={quote.cart_version} total={quote.total} />
                {quote.over_budget && (
                  <p className="notice">
                    Completing this order approves ₹{quote.total}, above your
                    saved budget of ₹{user?.profile.budget}.
                  </p>
                )}
                <div className="actions">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => send("yes")}
                  >
                    {quote.above_2000
                      ? (advanced ? "Final approval · ₹" : "Confirm ₹") +
                        quote.total
                      : "Place order · ₹" + quote.total}
                  </button>
                  <button disabled={busy} onClick={() => send("no")}>
                    Go back
                  </button>
                </div>
              </div>
            )}
            {warning && <p role="status">{warning}</p>}
            {trace && (
              <p role="status" className="activity">
                {trace}…
              </p>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              guest(input).catch((e) => setError(e.message));
            }}
          >
            <div className="entry">
              {Recognition && (
                <button
                  type="button"
                  className="mic"
                  title={
                    listening ? "Stop recording" : "Dictate, review, then send"
                  }
                  aria-label="Voice input"
                  aria-pressed={listening}
                  onClick={listen}
                  disabled={busy}
                >
                  <svg
                    width="19"
                    height="22"
                    viewBox="0 0 20 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <rect x="6" y="2" width="8" height="13" rx="4" />
                    <path d="M3 11a7 7 0 0014 0M10 18v4m-4 0h8" />
                  </svg>
                </button>
              )}
              <input
                aria-label="Message Genie"
                autoComplete="off"
                placeholder={listening ? "Listening…" : "Ask Genie for food…"}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={500}
              />
              <button
                className="primary"
                disabled={busy || listening || !options || !input.trim()}
                aria-label="Send message"
              >
                Send ↑
              </button>
            </div>
            <div className="footer">
              <span>
                {user
                  ? user.profile.city + " · " + user.profile.diet
                  : "Guest · Bengaluru · veg"}{" "}
                <button
                  type="button"
                  className="plain"
                  onClick={() => setSettings(true)}
                >
                  {user ? "Edit" : "Change"}
                </button>
              </span>
              <div>
                {"speechSynthesis" in window && (
                  <button
                    type="button"
                    className="plain"
                    aria-pressed={voice}
                    onClick={() => {
                      if (voice) window.speechSynthesis.cancel();
                      setVoice(!voice);
                    }}
                  >
                    {voice ? "Audio on" : "Read aloud"}
                  </button>
                )}
                <select
                  aria-label="Speech language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  <option value="en-IN">EN</option>
                  <option value="hi-IN">हिंदी</option>
                </select>
              </div>
            </div>
          </form>
        </section>
        <aside>
          <div className="row">
            <h2>Your cart</h2>
            <span className="count">
              {cart?.items.reduce((n: number, d: any) => n + d.quantity, 0) ??
                0}
            </span>
          </div>
          {cart?.items.length ? (
            <>
              <h3>{cart.restaurant}</h3>
              {cart.items.map((d: any) => (
                <div key={d.id} className="line">
                  <div className="row">
                    <strong>{d.name}</strong>
                    <b>₹{d.subtotal}</b>
                  </div>
                  <div className="quantity">
                    <button
                      disabled={busy}
                      aria-label={"Decrease " + d.name}
                      onClick={() => change(d, d.quantity - 1)}
                    >
                      −
                    </button>
                    {d.quantity}
                    <button
                      disabled={busy}
                      aria-label={"Increase " + d.name}
                      onClick={() => change(d, d.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
              <div className="row">
                <strong>Total</strong>
                <strong>₹{cart.total}</strong>
              </div>
              <p>
                {cart.eta_minutes} min · {cart.destination}
              </p>
              {cart.max_total != null && cart.total <= cart.max_total && (
                <p className="cap" role="status">
                  ₹{cart.max_total - cart.total} left of your ₹{cart.max_total}{" "}
                  limit
                </p>
              )}
              {cart.conflicts?.map((message: string) => (
                <p key={message} role="alert">
                  {message} Remove or replace items before checkout.
                </p>
              ))}
              <button
                className="primary"
                disabled={busy || !!cart.conflicts?.length}
                onClick={() => send("checkout")}
              >
                Review order
              </button>
            </>
          ) : (
            <div className="empty">
              <div className="bag" aria-hidden="true"></div>
              <strong>Your cart is empty</strong>
              <p>Choose a dish in chat to get started.</p>
            </div>
          )}
          {user && (
            <>
              <hr />
              {cart.items.length > 0 && (
                <Invite active={user.sharing} reload={refresh} />
              )}
              <h3>Food preferences</h3>
              <p>
                {user.profile.diet} · ₹{user.profile.budget} budget
                <br />
                {user.profile.allergens.length
                  ? "Avoid " + user.profile.allergens.join(", ")
                  : "No allergies saved"}
              </p>
            </>
          )}
          {user?.orders.length > 0 && (
            <>
              <h3>Recent orders</h3>
              {user.orders.some((o: any) => o.status !== "CANCELLED") && (
                <button
                  className="plain"
                  disabled={busy}
                  onClick={() => send("order again")}
                >
                  Find my last meal
                </button>
              )}
              {user.orders.filter((o: any) => o.status !== "CANCELLED").length >
                1 && (
                <button
                  className="plain"
                  disabled={busy}
                  onClick={() => send("my usual")}
                >
                  My usual
                </button>
              )}
              {user.orders.map((o: any) => (
                <Order
                  key={o.order_id}
                  initial={o}
                  notify={(body) =>
                    setMessages((prev) => [...prev, { from: "Genie", body }])
                  }
                  refresh={refresh}
                  fail={setError}
                />
              ))}
            </>
          )}
        </aside>
      </article>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  location.hash.startsWith("#group=") ? <Group /> : <App />,
);
