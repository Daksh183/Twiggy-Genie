import { enabledKey, modelName } from "./agent/provider.ts";
import { randomBytes } from "node:crypto";
import { edit, catalogue, summary, type State } from "./commerce.ts";
import { shops, menu } from "../db/store.ts";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { z } from "zod";
import { cities, allergens, type DB } from "../db/store.ts";
import { schemas, check, profile, type Tool } from "../contracts/tools.ts";
import { fresh, commerce, orderView } from "./commerce.ts";
import { ownerFor, createSession, digest } from "./identity.ts";
import { serveMcp, connect } from "./mcp.ts";
import { serial, resetConversation, turn } from "./agent/controller.ts";
export function createApp(db: DB, internalOrigin: string) {
  const app = express();
  app.set("json escape", true);
  app.disable("x-powered-by");
  app.set(
    "trust proxy",
    process.env.PROXY_HOPS ? Number(process.env.PROXY_HOPS) : false,
  );
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    );
    next();
  });
  const windows = new Map<string, { expires: number; count: number }>();
  function quota(key: string, max: number) {
    const now = Date.now();
    const current = windows.get(key);
    if (!current || current.expires <= now) {
      if (windows.size >= 10000)
        for (const [k, r] of windows) if (r.expires <= now) windows.delete(k);
      if (windows.size >= 10000) return false;
      windows.set(key, { expires: now + 60000, count: 1 });
      return true;
    }
    return ++current.count <= max;
  }
  app.use((req, res, next) => {
    const identity = [
      "/api/signup",
      "/api/login",
      "/api/guest",
      "/api/eval/token",
    ].includes(req.path);
    const group = req.path === "/api/group/join";
    if (
      req.method === "POST" &&
      (identity || group) &&
      !quota((group ? "group" : "identity") + req.ip, group ? 180 : 120)
    )
      return res
        .status(429)
        .set("Retry-After", "60")
        .json({ error: "Please retry in a minute." });
    next();
  });
  app.use(express.json({ limit: "24kb" }));
  app.use((req, res, next) => {
    const origin = req.get("origin");
    if (
      origin &&
      origin !== (process.env.APP_ORIGIN || "http://" + req.get("host"))
    )
      return res.sendStatus(403);
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.get("/healthz", (_, res) => res.json({ ok: true }));
  app.get("/readyz", async (_, res) => {
    const result = (
      await db.query(
        "SELECT (SELECT COUNT(*) FROM restaurants) AS restaurants,(SELECT COUNT(*) FROM dishes) AS dishes",
      )
    ).rows[0];
    res
      .status(
        Number(result.restaurants) === 120 && Number(result.dishes) === 3000
          ? 200
          : 503,
      )
      .json(result);
  });
  app.get("/api/options", (_, res) =>
    res.json({
      cities,
      allergens,
      model: enabledKey() ? modelName() : "local",
    }),
  );
  app.post("/api/eval/token", async (req, res) =>
    res.json({ token: await createSession(db, "eval", req.body) }),
  );
  const cookie = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.APP_ORIGIN?.startsWith("https://"),
    path: "/",
  };
  app.post(["/api/signup", "/api/login", "/api/guest"], async (req, res) => {
    const token = await createSession(db, req.path.slice(5), req.body);
    res
      .cookie("genie", token, { ...cookie, maxAge: 86400000 })
      .json({ ok: true });
  });
  // The fragment capability can only read the filtered menu or append a line.
  app.post("/api/group/join", async (req, res) => {
    const { owner, key, dish_id, quantity, avoid, vegetarian } = z
      .object({
        owner: z.string().uuid(),
        key: z.string().regex(/^[0-9a-f]{64}$/),
        dish_id: z
          .string()
          .regex(/^D\d{4}$/)
          .optional(),
        quantity: z.number().int().min(1).max(10).default(1),
        avoid: z.array(z.enum(allergens)).max(20).default([]),
        vegetarian: z.boolean().default(false),
      })
      .strict()
      .parse(req.body);
    const value = await db.transaction(async (q) => {
      const s: State = (
        await q("SELECT state FROM users WHERE id=$1 FOR UPDATE", [owner])
      ).rows[0]?.state;
      check(
        s?.invite &&
          s.invite.expires > Date.now() &&
          s.invite.hash === digest(key),
        "This group invitation is no longer active.",
      );
      const restaurant = s.invite.restaurant;
      check(shops.get(restaurant)?.is_open, "Restaurant closed");
      const offer = catalogue(
        s,
        { allergens: avoid, veg: vegetarian },
        restaurant,
      ) as any;
      if (dish_id) {
        check(
          offer.dishes.some((d: any) => d.id === dish_id),
          "This dish is outside your shared menu filters.",
        );
        check(
          menu.get(dish_id)?.restaurant_id === restaurant,
          "Choose a dish from this group menu.",
        );
        edit(s, { dish_id, quantity });
        await q("UPDATE users SET state=$1 WHERE id=$2", [
          JSON.stringify(s),
          owner,
        ]);
      }
      const cart = summary(s);

      return {
        restaurant: offer.name,
        allergen_options: allergens,
        dishes: offer.dishes,
        items: cart.items.map((d) => ({
          name: d.name,
          quantity: d.quantity,
          subtotal: d.subtotal,
        })),
        total: cart.total,
      };
    });
    res.json(value);
  });
  app.use(["/api", "/mcp"], async (req, res, next) => {
    const token =
      req.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1] ??
      (req.baseUrl === "/api"
        ? req.headers.cookie?.match(/(?:^|;\s*)genie=([a-f0-9]{64})\b/)?.[1]
        : undefined);
    const owner = token && (await ownerFor(db, token));
    if (!owner) return res.status(401).json({ error: "Please sign in." });
    if (req.path === "/chat" && !quota("chat:" + owner, 40))
      return res
        .status(429)
        .set("Retry-After", "60")
        .json({ error: "Pause for a minute and try again." });
    res.locals = { owner, token };
    next();
  });
  app.post("/mcp", (req, res) => serveMcp(req, res, db, res.locals.owner));
  app.all("/mcp", (_, res) => res.status(405).set("Allow", "POST").end());
  app.post("/api/group/invite", async (req, res) => {
    const key = randomBytes(32).toString("hex");
    const owner = res.locals.owner;
    const invite = await db.transaction(async (q) => {
      const state: State = (
        await q("SELECT state FROM users WHERE id=$1 FOR UPDATE", [owner])
      ).rows[0].state;
      if (req.body.revoke === true) delete state.invite;
      else {
        const restaurant = summary(state).items[0]?.restaurant_id;
        check(restaurant, "Start a cart before inviting friends.");
        state.invite = {
          hash: digest(key),
          expires: Date.now() + 1800000,
          restaurant,
        };
      }
      await q("UPDATE users SET state=$1 WHERE id=$2", [
        JSON.stringify(state),
        owner,
      ]);
      return state.invite;
    });
    res.json(
      invite ? { owner, key, expires: invite.expires } : { revoked: true },
    );
  });
  app.post("/api/logout", async (_, res) => {
    resetConversation(res.locals.owner);
    await db.query("DELETE FROM sessions WHERE digest=$1", [
      digest(res.locals.token),
    ]);
    res.clearCookie("genie", cookie).json({ ok: true });
  });
  app.get("/api/profile", async (_, res) => {
    const id = res.locals.owner;
    const state = (await db.query("SELECT state FROM users WHERE id=$1", [id]))
      .rows[0].state;
    const orders = (
      await db.query(
        "SELECT * FROM orders WHERE owner=$1 ORDER BY placed DESC LIMIT 10",
        [id],
      )
    ).rows.map((r) => orderView(r, Date.now()));
    res.json({
      profile: state.profile,
      orders,
      sharing: state.invite?.expires > Date.now(),
      cart: await commerce(db, id)("view_cart", {}),
    });
  });
  app.patch("/api/profile", async (req, res) => {
    const result = await db.transaction(async (q) => {
      const state = (
        await q("SELECT state FROM users WHERE id=$1 FOR UPDATE", [
          res.locals.owner,
        ])
      ).rows[0].state;
      const { clear_cart, ...fields } = req.body;
      const merged = { ...state.profile, ...fields };
      if (fields.address === null) delete merged.address;
      if (fields.city !== undefined && fields.city !== state.profile.city) {
        if (fields.lat === undefined && fields.lng === undefined) {
          delete merged.lat;
          delete merged.lng;
        }
        if (fields.address === undefined) delete merged.address;
      }
      if (fields.lat === null && fields.lng === null) {
        delete merged.lat;
        delete merged.lng;
      }
      const p = profile.parse(merged);
      check(
        !Object.keys(state.lines).length || req.body.clear_cart === true,
        "Clear your cart before editing your profile",
      );
      await q("UPDATE users SET state=$1 WHERE id=$2", [
        JSON.stringify(fresh(p, state.version + 1)),
        res.locals.owner,
      ]);
      return p;
    });
    resetConversation(res.locals.owner);
    res.json(result);
  });
  const route =
    (tool: Tool, params: (req: Request) => unknown) =>
    async (req: Request, res: Response) => {
      res.json(await commerce(db, res.locals.owner)(tool, params(req)));
    };
  function searchParams(req: Request) {
    const params: Record<string, unknown> = Object.create(null);
    const numeric = new Set([
      "limit",
      "min_rating",
      "max_price",
      "max_total",
      "max_eta_minutes",
      "min_spice",
      "max_spice",
    ]);
    for (const [key, value] of Object.entries(req.query)) {
      if (key === "allergens") {
        params[key] = [value]
          .flat()
          .flatMap((v) => z.string().parse(v).split(","));
        continue;
      }
      const raw = z.string().parse(value).trim();
      if (key === "veg")
        params[key] = z
          .stringbool({ truthy: ["true"], falsy: ["false"] })
          .parse(raw);
      else if (numeric.has(key))
        params[key] = Number(
          z
            .string()
            .regex(/^\d+(?:\.\d+)?$/)
            .parse(raw),
        );
      else params[key] = raw;
    }
    return params;
  }
  app.get("/api/restaurants", route("search_restaurants", searchParams));
  app.get(
    "/api/restaurants/:id/menu",
    route("get_menu", (req) => ({
      ...searchParams(req),
      restaurant_id: req.params.id,
    })),
  );
  app.get(
    "/api/cart",
    route("view_cart", () => ({})),
  );
  app.get(
    "/api/orders/:id",
    route("track_order", (req) => ({ order_id: req.params.id })),
  );
  app.get("/api/orders/:id/events", async (req, res) => {
    const read = () =>
      commerce(db, res.locals.owner)("track_order", {
        order_id: req.params.id,
      });
    let order = await read();
    res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
    const emit = () => res.write("data: " + JSON.stringify(order) + "\n\n");
    emit();
    if (["CANCELLED", "DELIVERED"].includes(order.status)) {
      res.end();
      return;
    }
    const timer = setInterval(async () => {
      try {
        order = await read();
        emit();
        if (["CANCELLED", "DELIVERED"].includes(order.status)) res.end();
      } catch {
        res.end();
      }
    }, 5000);
    res.on("close", () => clearInterval(timer));
  });
  app.post("/api/tools/:tool", async (req, res) => {
    const tool = req.params.tool as Tool;
    check(Object.hasOwn(schemas, tool), "Invalid tool");
    const mcp = await connect(internalOrigin, res.locals.token);
    try {
      res.json(await mcp.call(tool, req.body));
    } finally {
      await mcp.close();
    }
  });
  app.post("/api/reset", (_, res) => {
    resetConversation(res.locals.owner);
    res.json({ ok: true });
  });
  app.post("/api/chat", async (req, res) => {
    const { text } = z
      .object({ text: z.string().trim().min(1).max(500) })
      .parse(req.body);
    const recent: { latest?: string; favorite?: string } = {};
    if (
      /regular|last order|track|where is my order|last time|usual|same as before|order again|pehle|wahi|dobara/i.test(
        text,
      )
    ) {
      const rows = (
        await db.query(
          "SELECT id,cancelled,snapshot FROM orders WHERE owner=$1 ORDER BY placed DESC LIMIT 20",
          [res.locals.owner],
        )
      ).rows;
      recent.latest = rows[0]?.id;
      const past = rows.filter((x) => !x.cancelled);
      const signature = (x: any) =>
        x.snapshot.items
          .map((i: any) => i.id)
          .sort()
          .join(",");
      const counts = new Map<string, number>();
      for (const row of past)
        counts.set(signature(row), (counts.get(signature(row)) ?? 0) + 1);
      const ranked = past
        .slice()
        .sort((a, b) => counts.get(signature(b))! - counts.get(signature(a))!);
      recent.favorite = /usual|regular/i.test(text)
        ? ranked[0]?.id
        : past[0]?.id;
    }
    const mcp = await connect(internalOrigin, res.locals.token);
    res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
    const send = (event: unknown) =>
      res.write("data: " + JSON.stringify(event) + "\n\n");
    try {
      const result = await serial(res.locals.owner, () =>
        turn(
          res.locals.owner,
          text,
          async (name, args) => {
            send({ tool: name });
            return mcp.call(name, args);
          },
          recent,
        ),
      );
      // Stream only validated display text. Checkout controls arrive with the final event.
      const chunks = result.message.match(/(?:\S+\s*){1,4}/gu) ?? [];
      for (const delta of chunks) {
        if (res.destroyed) break;
        send({ delta });
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
      send({
        result: {
          ...result,
          preview:
            "preview" in result && result.preview
              ? {
                  ...(result.preview as Record<string, unknown>),
                  confirmation_id: undefined,
                }
              : undefined,
        },
      });
    } catch (e) {
      send({ error: e instanceof Error ? e.message : "Please try again" });
    } finally {
      res.end();
      await mcp.close();
    }
  });
  app.use(express.static("dist", { dotfiles: "deny", index: "index.html" }));
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError)
      return res.status(400).json({ error: err.issues[0].message });
    if (err.code === "23505")
      return res.status(409).json({ error: "Account already exists" });
    if (err.code || err instanceof TypeError) {
      console.error(err.code ?? err.name);
      return res.status(500).json({ error: "Service unavailable" });
    }
    res.status(400).json({ error: err.message });
  });
  return app;
}
