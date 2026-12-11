// The only accounts allowed to sign in to /admin. The username is the email address. All share the one password
// whose hash is in the host env file. The list comes from ADMIN_EMAILS (comma separated) in that same file; an empty
// or missing list allows nobody.
export function parseEmails(value) {
  return String(value ?? "").split(",").map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@"));
}

export function isAllowedEmail(input, list) {
  const e = String(input ?? "").trim().toLowerCase();
  let ok = false;
  for (const a of list) if (a === e) ok = true;   // no early exit
  return ok;
}
