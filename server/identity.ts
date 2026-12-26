import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { profile, check, type Profile } from "../contracts/tools.ts";
import { fresh } from "./commerce.ts";
import type { DB } from "../db/store.ts";
const derive = promisify(scrypt);
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
});
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export async function createSession(db: DB, action: string, body: any) {
  let id = randomUUID(),
    email = null,
    password = null,
    initial: Profile | undefined;
  if (action === "login" || action === "signup") {
    const c = credentials.parse(body);
    email = c.email;
    if (action === "login") {
      const row = (
        await db.query("SELECT id,password FROM users WHERE email=$1", [email])
      ).rows[0];
      const [salt, expected] = row?.password?.split(".") ?? ["unused", ""];
      const hash = (await derive(c.password, salt, 64)) as Buffer;
      check(
        row && timingSafeEqual(hash, Buffer.from(expected, "hex")),
        "Incorrect email or password",
      );
      id = row.id;
    } else {
      initial = profile.parse(body.profile);
      const salt = randomBytes(16).toString("hex");
      password =
        salt +
        "." +
        ((await derive(c.password, salt, 64)) as Buffer).toString("hex");
    }
  } else initial = profile.parse(body);
  const token = randomBytes(32).toString("hex");
  await db.transaction(async (q) => {
    if (initial)
      await q(
        "INSERT INTO users(id,email,password,state) VALUES($1,$2,$3,$4)",
        [id, email, password, JSON.stringify(fresh(initial))],
      );
    await q("INSERT INTO sessions VALUES($1,$2,now()+interval '24 hours')", [
      digest(token),
      id,
    ]);
  });
  return token;
}
export async function ownerFor(db: DB, token: string) {
  return (
    await db.query(
      "SELECT owner FROM sessions WHERE digest=$1 AND expires>now()",
      [digest(token)],
    )
  ).rows[0]?.owner as string | undefined;
}
