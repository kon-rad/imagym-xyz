// The only accounts allowed to sign in to /admin. The username is the email address. All share the one
// password whose hash is in the host env file. To add a person, add the address here and release.
export const ADMIN_EMAILS = ["konradmgnat@gmail.com"];

export function isAllowedEmail(input, list = ADMIN_EMAILS) {
  const e = String(input ?? "").trim().toLowerCase();
  let ok = false;
  for (const a of list) if (a.toLowerCase() === e) ok = true;   // no early exit
  return ok;
}
