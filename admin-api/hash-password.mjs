// Run on the host: node hash-password.mjs
// Prompts for the password without echo and prints the three env lines to paste into the env file.
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { hashPassword } from "./src/auth.mjs";

const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: true });
rl._writeToOutput = (s) => { if (s.includes("Password")) process.stderr.write(s); };
rl.question("Password (min 14 chars): ", (pw) => {
  rl.close();
  process.stderr.write("\n");
  if (pw.length < 14) { console.error("Too short."); process.exit(1); }
  console.log(`ADMIN_PASSWORD_HASH=${hashPassword(pw)}`);
  console.log(`ADMIN_SESSION_SECRET=${randomBytes(32).toString("hex")}`);
});
