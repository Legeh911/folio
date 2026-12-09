// Creates .env from .env.example (if missing) and fills in AUTH_SECRET (if empty). Safe to re-run.
import { existsSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

if (!existsSync(".env")) {
  copyFileSync(".env.example", ".env");
  console.log("Created .env from .env.example");
}
const env = readFileSync(".env", "utf8");
if (/^AUTH_SECRET=("")?\s*$/m.test(env)) {
  writeFileSync(".env", env.replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET="${randomBytes(32).toString("base64")}"`));
  console.log("Generated AUTH_SECRET in .env");
} else {
  console.log(".env already has AUTH_SECRET — left unchanged");
}
