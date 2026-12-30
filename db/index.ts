
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export function getDb(env:Cloudflare.Env) {
  if (!env.DB) {
    throw new Error(
      "Cloudflare D1 binding `DB` is unavailable. Bind a D1 database named DB to the Worker."
    );
  }

  return drizzle(env.DB, { schema });
}
