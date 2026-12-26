import { database } from "./store.ts";
const db = await database();
try {
  await db.migrate();
  await db.seed();
  console.log("Seeded 120 restaurants and 3000 dishes");
} finally {
  await db.close();
}
