import { test } from "node:test";
import { once } from "node:events";
import { database } from "../db/store.ts";
import { createApp } from "../server/app.ts";
test("real HTTP server and independent MCP clients", async () => {
  process.env.PGDATA_GENIE = "memory://";
  const db = await database("");
  await db.migrate();
  await db.seed();
  const port = 32107;
  process.env.EVAL_BASE_URL = "http://127.0.0.1:" + port;
  const service = createApp(db, process.env.EVAL_BASE_URL).listen(
    port,
    "127.0.0.1",
  );
  try {
    await once(service, "listening");
    await import("./smoke.ts");
  } finally {
    service.close();
    await db.close();
  }
});
