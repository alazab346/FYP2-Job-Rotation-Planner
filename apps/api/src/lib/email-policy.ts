// The email policy for every email the application accepts (recovery requests, account create/edit, bootstrap).
// The web app has an identical copy (apps/web/src/lib/email-policy.ts); both are tested against the same list of
// examples so they cannot drift apart. Stricter than a basic "has an @ and a dot" check, but not restrictive:
// plus signs, dots, hyphens, underscores and the other common local-part symbols are accepted, and any public suffix
// (.com, .org, .edu, .my, .co.uk, ...) is accepted: only the *structure* is checked, never a list of allowed domains.
// A well-formed address is not proof that a mailbox exists.
//
//  - one "@", total length 6..254, local part 1..64 characters;
//  - local part: letters, digits and  ! # $ % & ' * + / = ? ^ _ ~ -  separated by single dots (no leading, trailing or
//    doubled dots); no spaces, quotes, brackets or control characters (so no header injection);
//  - domain: at least two labels, each 1..63 letters/digits/hyphens that neither start nor end with a hyphen;
//  - the last label (the extension) is letters only, 2..63 long (or an internationalised "xn--" label).
export const EMAIL_MAX_LENGTH = 254;

const LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_~-]+)*$/;
const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const EXTENSION = /^(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{1,59})$/;

/** Whether `value` (already trimmed) is a structurally valid email address. */
export function isValidEmail(value: string): boolean {
  if (value.length < 6 || value.length > EMAIL_MAX_LENGTH) return false;
  const at = value.indexOf("@");
  if (at < 1 || at !== value.lastIndexOf("@")) return false;
  const local = value.slice(0, at);
  const labels = value.slice(at + 1).split(".");
  if (local.length > 64 || !LOCAL.test(local)) return false;
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return false;
  return EXTENSION.test(labels[labels.length - 1]);
}
