import { database } from "./store.ts";
const db = await database();
try {
  await db.migrate();
} finally {
  await db.close();
}
