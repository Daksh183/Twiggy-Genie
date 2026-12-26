import { database } from "../db/store.ts";
import { createApp } from "./app.ts";
const publicUrl = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL;
if (publicUrl) process.env.APP_ORIGIN = new URL(publicUrl).origin;
if (
  process.env.NODE_ENV === "production" &&
  !process.env.DATABASE_URL &&
  !process.env.PGDATA_GENIE
)
  throw Error("Configure DATABASE_URL or a persistent PGDATA_GENIE location.");
if (process.env.NODE_ENV === "production" && !publicUrl)
  throw Error("Set APP_ORIGIN to the deployed HTTPS URL.");
const db = await database();
await db.migrate();
await db.seed();
const port = Number(process.env.PORT || 3000);
const app = createApp(
  db,
  process.env.INTERNAL_ORIGIN || "http://127.0.0.1:" + port,
);
const listener = app.listen(port, process.env.BIND_HOST || "0.0.0.0", () =>
  console.log("Twiggy Genie ready on port " + port),
);
function stop() {
  listener.close(async () => {
    await db.close();
    process.exit(0);
  });
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
