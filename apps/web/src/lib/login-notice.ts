// A one-time notice for the sign-in page after an Administrator renamed THEIR OWN Login ID (which ends their session).
// Router state cannot carry it reliably: signing out makes the app redirect to the sign-in page on its own, replacing
// any state passed with a manual redirect. sessionStorage (this tab only) survives that and is cleared once shown.
// It holds only the new Login ID (a name, not a secret); never a password or token.
const KEY = "jrp.loginIdChangedTo";

const storage = (): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null => {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
};

export function rememberLoginIdChange(newLoginId: string, s = storage()): void {
  try {
    s?.setItem(KEY, newLoginId);
  } catch {
    /* blocked: the notice is simply not shown */
  }
}

/** The new Login ID to announce, without removing it (safe to call while rendering). */
export function peekLoginIdChange(s = storage()): string | null {
  try {
    const v = s?.getItem(KEY);
    return v && v.length <= 100 ? v : null;
  } catch {
    return null;
  }
}

export function clearLoginIdChange(s = storage()): void {
  try {
    s?.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
