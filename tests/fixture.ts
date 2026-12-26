import { once } from "node:events";
import { database } from "../db/store.ts";
import { createApp } from "../server/app.ts";
export async function fixture() {
  const db = await databaseForTest();
  const port = 32000 + Math.floor(Math.random() * 22000);
  const server = createApp(db, "http://127.0.0.1:" + port).listen(
    port,
    "127.0.0.1",
  );
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw Error("Listener unavailable");
  const base = "http://127.0.0.1:" + address.port;
  return {
    base,
    db,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await db.close();
    },
  };
}
async function databaseForTest() {
  process.env.PGDATA_GENIE = "memory://";
  const db = await database("");
  await db.migrate();
  await db.seed();
  return db;
}
