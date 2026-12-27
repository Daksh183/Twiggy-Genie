import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { readFileSync, mkdirSync } from "node:fs";
import { z } from "zod";
const source = (file: string) =>
  JSON.parse(
    readFileSync(
      new URL("./twiggy_genie_v1/" + file + ".json", import.meta.url),
      "utf8",
    ),
  );
export const restaurant = z.object({
  id: z.string().regex(/^R\d{3}$/),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  rating: z.number(),
  is_open: z.boolean(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  open_hours: z.string(),
  price_band: z.number(),
});
export const dish = z.object({
  id: z.string().regex(/^D\d{4}$/),
  name: z.string(),
  restaurant_id: z.string(),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  allergens: z.string().array(),
  price: z.number().int().positive(),
  rating: z.number(),
  prep_minutes: z.number(),
  spice_level: z.number().min(0).max(5),
});
export type Restaurant = z.infer<typeof restaurant>;
export type Dish = z.infer<typeof dish>;
// Exclude untrusted restaurant descriptions from the commerce projection.
export const restaurants = restaurant
  .array()
  .length(120)
  .parse(source("restaurants"));
export const dishes = dish.array().length(3000).parse(source("dishes"));
export const shops = new Map(restaurants.map((r) => [r.id, r]));
export const menu = new Map(dishes.map((d) => [d.id, d]));
export const cities = [...new Set(restaurants.map((r) => r.city))];
export const allergens = [
  ...new Set(dishes.flatMap((d) => d.allergens)),
].sort();
if (
  menu.size !== 3000 ||
  shops.size !== 120 ||
  cities.length !== 6 ||
  restaurants.some(
    (r) => dishes.filter((d) => d.restaurant_id === r.id).length !== 25,
  )
)
  throw Error("Invalid catalogue");
export type SQL = (sql: string, args?: any[]) => Promise<{ rows: any[] }>;
export async function database(url = process.env.DATABASE_URL) {
  const pool = url ? new Pool({ connectionString: url }) : null;
  if (!pool) mkdirSync(".local", { recursive: true });
  const local = pool
    ? null
    : new PGlite(process.env.PGDATA_GENIE || ".local/postgres");
  const query: SQL = (sql, args) =>
    pool ? pool.query(sql, args) : local!.query(sql, args);
  async function transaction<T>(fn: (q: SQL) => Promise<T>): Promise<T> {
    if (local)
      return local.transaction((tx) => fn((sql, args) => tx.query(sql, args)));
    const conn = await pool!.connect();
    try {
      await conn.query("BEGIN");
      const result = await fn((sql, args) => conn.query(sql, args));
      await conn.query("COMMIT");
      return result;
    } catch (e) {
      await conn.query("ROLLBACK");
      throw e;
    } finally {
      conn.release();
    }
  }
  async function migrate() {
    for (const sql of [
      "CREATE TABLE IF NOT EXISTS restaurants(id text PRIMARY KEY, data jsonb NOT NULL)",
      "CREATE TABLE IF NOT EXISTS dishes(id text PRIMARY KEY, restaurant_id text REFERENCES restaurants(id), data jsonb NOT NULL)",
      "CREATE TABLE IF NOT EXISTS users(id uuid PRIMARY KEY, email text UNIQUE, password text, state jsonb NOT NULL)",
      "CREATE TABLE IF NOT EXISTS sessions(digest text PRIMARY KEY, owner uuid REFERENCES users(id), expires timestamptz NOT NULL)",
      "CREATE TABLE IF NOT EXISTS orders(id uuid PRIMARY KEY, owner uuid REFERENCES users(id), confirmation uuid UNIQUE NOT NULL, snapshot jsonb NOT NULL, placed bigint NOT NULL, cancelled bigint)",
      "CREATE INDEX IF NOT EXISTS orders_owner ON orders(owner,placed DESC)",
    ])
      await query(sql);
  }
  async function seed() {
    await transaction(async (q) => {
      await q(
        "INSERT INTO restaurants SELECT value->>'id',value FROM jsonb_array_elements($1::jsonb) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
        [JSON.stringify(restaurants)],
      );
      await q(
        "INSERT INTO dishes SELECT value->>'id',value->>'restaurant_id',value FROM jsonb_array_elements($1::jsonb) ON CONFLICT(id) DO UPDATE SET data=excluded.data, restaurant_id=excluded.restaurant_id",
        [JSON.stringify(dishes)],
      );
    });
  }
  return {
    query,
    transaction,
    migrate,
    seed,
    close: async () => {
      if (pool) await pool.end();
      else await local!.close();
    },
  };
}
export type DB = Awaited<ReturnType<typeof database>>;
