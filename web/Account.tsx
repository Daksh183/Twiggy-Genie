import React, { useState } from "react";
import { api } from "./api";
export function Account({
  options,
  user,
  done,
  close,
}: {
  options: any;
  user: any;
  done: () => Promise<void>;
  close: () => void;
}) {
  const [mode, setMode] = useState(user ? "profile" : "guest");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const p = user?.profile ?? {
    city: options.cities[0],
    diet: "veg",
    allergens: [],
    budget: 500,
  };
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const profile = {
      city: data.get("city"),
      diet: data.get("diet"),
      budget: Number(data.get("budget")),
      allergens: data.getAll("allergen"),
      address: data.get("address") || (user ? null : undefined),
      lat: data.get("lat") ? Number(data.get("lat")) : user ? null : undefined,
      lng: data.get("lng") ? Number(data.get("lng")) : user ? null : undefined,
    };
    const credentials = {
      email: data.get("email"),
      password: data.get("password"),
    };
    setLoading(true);
    setError("");
    try {
      if (user) await api("profile", profile, "PATCH");
      else
        await api(
          mode,
          mode === "guest"
            ? profile
            : mode === "signup"
              ? { ...credentials, profile }
              : credentials,
        );
      await done();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="shade">
      <section
        className="settings"
        role="dialog"
        aria-modal="true"
        aria-label="Food preferences"
      >
        <div className="row">
          <h2>
            {user
              ? "Your preferences"
              : mode === "login"
                ? "Welcome back"
                : "Where should we deliver?"}
          </h2>
          <button
            type="button"
            className="plain"
            onClick={close}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        {!user && (
          <nav>
            {["guest", "signup", "login"].map((v, i) => (
              <button
                key={v}
                className={mode === v ? "selected" : ""}
                onClick={() => setMode(v)}
              >
                {["Guest", "Sign up", "Sign in"][i]}
              </button>
            ))}
          </nav>
        )}
        <form onSubmit={save}>
          {mode !== "guest" && !user && (
            <>
              <label>
                Email
                <input
                  name="email"
                  required
                  type="email"
                  autoComplete="email"
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  minLength={8}
                  required
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                />
              </label>
            </>
          )}
          {mode !== "login" && (
            <>
              <div className="fields">
                <label>
                  Delivery city
                  <select name="city" defaultValue={p.city}>
                    {options.cities.map((c: string) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Diet
                  <select name="diet" defaultValue={p.diet}>
                    {Object.entries({
                      veg: "Vegetarian",
                      nonveg: "Non-vegetarian",
                      jain: "Jain",
                      eggetarian: "Eggetarian",
                    }).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Address
                <input
                  placeholder="Optional for simulated delivery"
                  name="address"
                  maxLength={240}
                  defaultValue={p.address}
                />
              </label>
              <label>
                Usual budget (₹)
                <input
                  required
                  type="number"
                  min="0"
                  max="10000000"
                  name="budget"
                  defaultValue={p.budget}
                />
              </label>
              <details>
                <summary>Delivery coordinates for a more precise ETA</summary>
                <p>
                  Use a simulated location or leave both blank for the city
                  centre.
                </p>
                <div className="fields">
                  <label>
                    Latitude
                    <input
                      name="lat"
                      type="number"
                      min="-90"
                      max="90"
                      step="any"
                      defaultValue={p.lat}
                    />
                  </label>
                  <label>
                    Longitude
                    <input
                      name="lng"
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      defaultValue={p.lng}
                    />
                  </label>
                </div>
              </details>
              <fieldset>
                <legend>Allergens to exclude</legend>
                {options.allergens.map((a: string) => (
                  <label className="choice" key={a}>
                    <input
                      type="checkbox"
                      name="allergen"
                      value={a}
                      defaultChecked={p.allergens.includes(a)}
                    />
                    {a.replaceAll("_", " ")}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={loading}>
            {loading
              ? "Saving…"
              : user
                ? "Save preferences"
                : mode === "login"
                  ? "Sign in"
                  : mode === "signup"
                    ? "Create account"
                    : "Start ordering"}
          </button>
        </form>
        {user && (
          <button
            className="plain"
            onClick={() =>
              api("logout", {})
                .then(() => location.reload())
                .catch((e) => setError(e.message))
            }
          >
            Sign out
          </button>
        )}
      </section>
    </div>
  );
}
