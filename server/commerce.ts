import { requestedDish } from "../contracts/preferences.ts";
import { randomUUID } from "node:crypto";
import {
  menu,
  shops,
  restaurants,
  dishes,
  type DB,
  type Dish,
  type Restaurant,
} from "../db/store.ts";
import { schemas, check, type Tool, type Profile } from "../contracts/tools.ts";
export type State = {
  profile: Profile;
  lines: Record<string, number>;
  version: number;
  quote?: {
    firstApproved?: boolean;
    id: string;
    expires: number;
    version: number;
    total: number;
  };
  cap?: number;
  excluded: string[];
  unverifiedExclusion?: boolean;
  invite?: { hash: string; expires: number; restaurant: string };
  diet?: Profile["diet"];
};
export function fresh(profile: Profile, version = 0): State {
  return { profile, version, lines: {}, excluded: [] };
}
const rank = { jain: 0, veg: 1, eggetarian: 2, nonveg: 3 };
function stricter(a: Profile["diet"], b?: Profile["diet"]) {
  return b && rank[b] < rank[a] ? b : a;
}
function eligible(d: Dish, p: Profile) {
  const allowed =
    p.diet === "nonveg" ||
    (p.diet === "eggetarian"
      ? d.veg_type !== "nonveg"
      : d.veg_type === "veg" && (p.diet !== "jain" || d.jain_friendly));
  return allowed && !d.allergens.some((a) => p.allergens.includes(a));
}
function travel(r: Restaurant, p: Profile) {
  const local = restaurants.filter((t) => t.city === p.city);
  const lat = p.lat ?? local.reduce((s, x) => s + x.lat, 0) / local.length;
  const lng = p.lng ?? local.reduce((s, x) => s + x.lng, 0) / local.length;
  const rad = Math.PI / 180;
  const a =
    Math.sin(((r.lat - lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(r.lat * rad) *
      Math.sin(((r.lng - lng) * rad) / 2) ** 2;
  return Math.ceil(2 * 6371 * Math.asin(Math.sqrt(Math.min(1, a))) * 3);
}
function restrictions(s: State) {
  return {
    ...s.profile,
    diet: stricter(s.profile.diet, s.diet),
    allergens: [...new Set([...s.profile.allergens, ...s.excluded])],
  };
}
type Filter = ReturnType<typeof schemas.search_restaurants.parse>;
export function catalogue(state: State, f: Filter, restaurantId?: string) {
  const base = restrictions(state);
  const p = {
    ...base,
    diet: stricter(base.diet, f.diet),
    allergens: [...base.allergens, ...(f.allergens ?? [])],
  };
  const query = (f.query ?? "").trim().toLowerCase();
  const results = [];
  for (const r of restaurants) {
    if (
      r.city !== p.city ||
      (restaurantId ? r.id !== restaurantId : !r.is_open) ||
      r.rating < (f.min_rating ?? 0) ||
      !r.cuisine.toLowerCase().includes(f.cuisine?.toLowerCase() ?? "")
    )
      continue;
    const mins = travel(r, p);
    const match =
      !requestedDish(query) &&
      [r.name, r.cuisine, r.id].some((v) => v.toLowerCase().includes(query));
    const items = dishes
      .filter(
        (d) =>
          d.restaurant_id === r.id &&
          eligible(d, p) &&
          (!f.veg || d.veg_type === "veg") &&
          (match ||
            d.name.toLowerCase().includes(query) ||
            d.id.toLowerCase() === query) &&
          d.price <=
            Math.min(
              f.max_price ?? Infinity,
              f.max_total ?? Infinity,
              state.cap ?? Infinity,
            ) &&
          d.prep_minutes + mins <= (f.max_eta_minutes ?? Infinity) &&
          d.spice_level >= (f.min_spice ?? 0) &&
          d.spice_level <= (f.max_spice ?? 5),
      )
      .map((d) => ({ ...d, eta_minutes: d.prep_minutes + mins }))
      .sort(
        (a, b) =>
          b.rating - a.rating ||
          a.eta_minutes - b.eta_minutes ||
          a.price - b.price ||
          a.id.localeCompare(b.id),
      );
    if (items.length || restaurantId)
      results.push({ ...r, travel_minutes: mins, dishes: items });
  }
  if (restaurantId) {
    if (!results.length) {
      const shop = shops.get(restaurantId);
      check(
        shop && shop.city === p.city,
        "Restaurant unavailable in this city",
      );
      return { ...shop, travel_minutes: travel(shop, p), dishes: [] };
    }
    return results[0];
  }
  return {
    restaurants: results
      .sort(
        (a, b) =>
          b.rating - a.rating ||
          a.travel_minutes - b.travel_minutes ||
          a.id.localeCompare(b.id),
      )
      .slice(0, f.limit ?? 20),
  };
}
export function summary(s: State, allowConflicts = false) {
  const conflicts: string[] = [];
  if (s.unverifiedExclusion)
    conflicts.push(
      "The menu cannot verify your ingredient exclusion. Checkout is paused. To correct a mistake, clear your cart and save your profile again.",
    );
  const p = restrictions(s);
  const items = Object.entries(s.lines).map(([id, quantity]) => {
    const d = menu.get(id);
    check(d, "Unknown dish");
    if (!eligible(d, p))
      conflicts.push(d.name + " violates a diet or allergen restriction.");
    const r = shops.get(d.restaurant_id)!;
    check(
      r.is_open && r.city === p.city,
      "Restaurant closed or outside delivery area",
    );
    return {
      ...d,
      quantity,
      subtotal: d.price * quantity,
      eta_minutes: d.prep_minutes + travel(r, p),
    };
  });
  check(
    new Set(items.map((d) => d.restaurant_id)).size <= 1,
    "Clear the cart before changing restaurants",
  );
  const total = items.reduce((sum, x) => sum + x.subtotal, 0);
  if (total > (s.cap ?? Infinity))
    conflicts.push("Cart exceeds your explicit limit of ₹" + s.cap + ".");
  if (!allowConflicts) check(!conflicts.length, conflicts.join(" "));
  return {
    ...(conflicts.length ? { conflicts } : {}),
    items,
    restaurant: items.length ? shops.get(items[0].restaurant_id)?.name : null,
    total,
    eta_minutes: Math.max(0, ...items.map((d) => d.eta_minutes)),
    destination: p.address ?? p.city,
    cart_version: s.version,
    over_budget: total > p.budget,
    above_2000: total > 2000,
    max_total: s.cap,
  };
}
function tighten(s: State, a: ReturnType<typeof schemas.add_to_cart.parse>) {
  s.excluded = [...new Set([...s.excluded, ...(a.allergens ?? [])])];
  s.diet = stricter(s.diet ?? s.profile.diet, a.diet);
  if (a.max_total !== undefined)
    s.cap = Math.min(s.cap ?? Infinity, a.max_total);
}
export function edit(
  s: State,
  a: ReturnType<typeof schemas.add_to_cart.parse>,
) {
  const {
    dish_id: id,
    quantity = 1,
    operation = "add",
    replace_dish_id: old,
  } = a;
  const lines = s.lines;
  if (operation === "restrict") {
    check(
      a.cart_version !== undefined &&
        (id ? lines[id] : !Object.keys(lines).length),
      "Select a current cart line and version",
    );
    if (a.unverified_exclusion) s.unverifiedExclusion = true;
    tighten(s, a);
    s.version++;
    delete s.quote;
    return summary(s, true);
  }
  check(id && menu.has(id), "Unknown dish");
  if (operation === "swap") {
    check(old && lines[old], "Choose an existing item to swap");
    delete lines[old];
  }
  if (operation === "remove" || (operation === "set" && quantity === 0)) {
    check(lines[id], "Item missing");
    delete lines[id];
  } else {
    check(quantity > 0, "Quantity must be positive");
    lines[id] = operation === "set" ? quantity : (lines[id] ?? 0) + quantity;
    check(lines[id] <= 99, "Maximum quantity is 99");
  }
  if (Object.keys(lines).length) {
    tighten(s, a);
  } else {
    delete s.invite;
    delete s.cap;
    delete s.diet;
    s.excluded = [];
  }
  s.version++;
  delete s.quote;
  return summary(
    s,
    operation === "remove" || (operation === "set" && quantity === 0),
  );
}
export function orderView(row: any, now: number) {
  const age = (now - Number(row.placed)) / 60000;
  const eta = row.snapshot.eta_minutes;
  const status = row.cancelled
    ? "CANCELLED"
    : age >= eta
      ? "DELIVERED"
      : age >= eta * 0.65
        ? "OUT_FOR_DELIVERY"
        : age >= 2
          ? "PREPARING"
          : age >= 0.5
            ? "ACCEPTED"
            : "PLACED";
  return {
    ...row.snapshot,
    order_id: row.id,
    status,
    placed_at: new Date(Number(row.placed)).toISOString(),
    remaining_minutes: row.cancelled ? 0 : Math.max(0, Math.ceil(eta - age)),
    can_cancel: !row.cancelled && age < 2,
  };
}
export function commerce(db: DB, owner: string, now = Date.now) {
  return async function execute(name: Tool, input: unknown) {
    const a = schemas[name].parse(input);
    return db.transaction(async (q) => {
      // Serialize cart edits and placement for this owner, including concurrent retries.
      const s: State = (
        await q("SELECT state FROM users WHERE id=$1 FOR UPDATE", [owner])
      ).rows[0]?.state;
      check(s, "Session expired");
      const time = now();
      const save = async () => {
        await q("UPDATE users SET state=$1 WHERE id=$2", [
          JSON.stringify(s),
          owner,
        ]);
      };
      if (name === "search_restaurants")
        return catalogue(s, schemas.search_restaurants.parse(a));
      if ("restaurant_id" in a) return catalogue(s, a, a.restaurant_id);
      if ("order_id" in a) {
        const row = (
          await q("SELECT * FROM orders WHERE id=$1 AND owner=$2 FOR UPDATE", [
            a.order_id,
            owner,
          ])
        ).rows[0];
        check(row, "Order unavailable");
        if (name === "cancel_order" && !row.cancelled) {
          check(orderView(row, time).can_cancel, "Preparation already started");
          row.cancelled = time;
          await q("UPDATE orders SET cancelled=$1 WHERE id=$2", [time, row.id]);
        }
        return orderView(row, time);
      }
      if ("confirmation_id" in a) {
        const previous = (
          await q("SELECT * FROM orders WHERE confirmation=$1 AND owner=$2", [
            a.confirmation_id,
            owner,
          ])
        ).rows[0];
        if (previous) return orderView(previous, time);
        check(
          s.quote &&
            s.quote.id === a.confirmation_id &&
            s.quote.expires > time &&
            s.quote.version === s.version,
          "Preview again to confirm this cart",
        );
        const cart = summary(s);
        check(
          cart.items.length && cart.total === s.quote.total,
          "Cart changed",
        );
        check(
          !cart.above_2000 || (s.quote.firstApproved && a.confirm_above_2000),
          "Confirm the high total separately",
        );
        check(
          !cart.over_budget || a.override_budget,
          "Approve the budget override",
        );
        const row = (
          await q(
            "INSERT INTO orders(id,owner,confirmation,snapshot,placed) VALUES($1,$2,$3,$4,$5) RETURNING *",
            [randomUUID(), owner, s.quote.id, JSON.stringify(cart), time],
          )
        ).rows[0];
        delete s.invite;
        Object.assign(s, fresh(s.profile, s.version + 1));
        delete s.quote;
        delete s.diet;
        delete s.cap;
        await save();
        return orderView(row, time);
      }
      if ("cart_version" in a && a.cart_version !== undefined)
        check(a.cart_version === s.version, "Cart changed. Refresh it.");
      if (name === "add_to_cart") {
        const result = edit(s, schemas.add_to_cart.parse(a));
        await save();
        return result;
      }
      const cart = summary(s, name === "view_cart");
      if (name === "preview_order") {
        check(cart.items.length, "Your cart is empty");
        const { first_approval_for: firstApproval } =
          schemas.preview_order.parse(a);
        if (firstApproval) {
          check(
            cart.above_2000 &&
              s.quote &&
              s.quote.id === firstApproval &&
              !s.quote.firstApproved &&
              s.quote.expires > time &&
              s.quote.version === s.version &&
              s.quote.total === cart.total,
            "Preview this cart again before approving the high total",
          );
        }
        s.quote = {
          id: randomUUID(),
          firstApproved: Boolean(firstApproval),
          expires: firstApproval ? s.quote!.expires : time + 300000,
          version: s.version,
          total: cart.total,
        };
        await save();
        return {
          ...cart,
          confirmation_id: s.quote.id,
          expires_at: new Date(s.quote.expires).toISOString(),
          approvals_required: cart.above_2000 && !firstApproval ? 2 : 1,
        };
      }
      return cart;
    });
  };
}
