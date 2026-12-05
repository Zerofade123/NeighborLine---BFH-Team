"use client";

import { useEffect, useId, useRef, useState } from "react";

type Mode = "sign-in" | "sign-up" | "link";
type DevUser = { id: string; name: string; email: string; role: string };
type Props = { next: string; initialError: string; initialMode: Mode; configured: boolean; devUsers: DevUser[] | null };

const tabs: { mode: Mode; label: string }[] = [
  { mode: "sign-in", label: "Sign in" },
  { mode: "sign-up", label: "Create account" },
  { mode: "link", label: "Email me a link" },
];
const endpoints: Record<Mode, string> = { "sign-in": "sign-in", "sign-up": "sign-up", link: "magic-link" };
const headings: Record<Mode, { title: string; lead: string; action: string; busy: string }> = {
  "sign-in": { title: "Welcome back.", lead: "Sign in to give an item, ask for one, or see your matches.", action: "Sign in", busy: "Signing in…" },
  "sign-up": { title: "Join your neighbors.", lead: "Create a free account. Your email is never shown on your listings.", action: "Create my account", busy: "Creating your account…" },
  link: { title: "No password needed.", lead: "We email you a link. Open it in this browser and you are signed in.", action: "Send me a sign-in link", busy: "Sending…" },
};

// Everything goes through /api/auth/*: this page never talks to the identity provider and holds no key.
async function post(path: string, body: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const response = await fetch("/api/auth/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    let data: Record<string, unknown> = {};
    try { data = await response.json(); } catch { /* handled below */ }
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "You seem to be offline. Check your connection and try again." } };
  }
}

export function LoginForm({ next, initialError, initialMode, configured, devUsers }: Props) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const id = useId();
  const messageRef = useRef<HTMLDivElement>(null);
  const copy = headings[mode];

  // Move focus to a new message so screen readers and keyboard users land on it.
  useEffect(() => { if ((error || notice) && messageRef.current) messageRef.current.focus(); }, [error, notice]);

  function choose(nextMode: Mode) { setMode(nextMode); setError(""); setNotice(""); }
  function onTabKey(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const target = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    choose(target.mode);
    document.getElementById(id + "-tab-" + target.mode)?.focus();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    const body = mode === "sign-in" ? { email, password } : mode === "sign-up" ? { email, password, name, next } : { email, next };
    const result = await post(endpoints[mode], body);
    if (!result.ok) {
      setBusy(false);
      setError(typeof result.data.error === "string" ? result.data.error : "That did not work. Please try again.");
      return;
    }
    if (mode === "link") {
      setBusy(false);
      setNotice("Check your inbox: if " + email.trim() + " can receive mail, a sign-in link is on its way. It can take a minute. Open it in this browser.");
      return;
    }
    if (mode === "sign-up" && result.data.needsConfirmation) {
      setBusy(false); setPassword("");
      setNotice("Almost there. We sent a confirmation link to " + email.trim() + ". Open it in this browser to finish creating your account.");
      return;
    }
    // A full page load, so the next page starts with the new session.
    window.location.assign(next);
  }

  async function devSignIn(user: DevUser) {
    setBusy(true); setError("");
    const result = await post("dev-sign-in", { id: user.id, name: user.name, email: user.email });
    if (result.ok) window.location.assign(next);
    else { setBusy(false); setError(typeof result.data.error === "string" ? result.data.error : "Development sign-in is not available."); }
  }

  return (
    <>
      <section className="auth-panel" aria-labelledby={id + "-title"}>
        <h1 id={id + "-title"}>{copy.title}</h1>
        <p className="auth-lead">{copy.lead}</p>

        <div className="auth-tabs" role="tablist" aria-label="Ways to sign in">
          {tabs.map((tab, index) => (
            <button key={tab.mode} type="button" role="tab" id={id + "-tab-" + tab.mode} aria-selected={mode === tab.mode} aria-controls={id + "-panel"} tabIndex={mode === tab.mode ? 0 : -1} onClick={() => choose(tab.mode)} onKeyDown={event => onTabKey(event, index)}>
              {tab.label}
            </button>
          ))}
        </div>

        <form className="auth-form" id={id + "-panel"} role="tabpanel" aria-labelledby={id + "-tab-" + mode} onSubmit={submit} noValidate={false}>
          <div ref={messageRef} tabIndex={-1} aria-live="polite">
            {error && <p className="auth-error" role="alert">{error}</p>}
            {notice && <p className="auth-notice">{notice}</p>}
            {!configured && !error && !notice && <p className="auth-error">Sign-in is not connected yet. The Supabase settings are missing on this server.</p>}
          </div>

          {mode === "sign-up" && (
            <label className="auth-field">
              First name
              <input name="name" type="text" required maxLength={50} autoComplete="given-name" value={name} onChange={event => setName(event.target.value)} />
              <small>Shown to neighbors on your listings and requests.</small>
            </label>
          )}
          <label className="auth-field">
            Email
            <input name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={email} onChange={event => setEmail(event.target.value)} />
          </label>
          {mode !== "link" && (
            <label className="auth-field">
              Password
              <input name="password" type="password" required minLength={mode === "sign-up" ? 8 : 1} maxLength={72} autoComplete={mode === "sign-up" ? "new-password" : "current-password"} value={password} onChange={event => setPassword(event.target.value)} />
              {mode === "sign-up" && <small>At least 8 characters.</small>}
            </label>
          )}
          <button className="auth-button" type="submit" disabled={busy}>{busy ? copy.busy : copy.action}</button>
        </form>

        <p className="auth-foot">
          {mode === "sign-in" ? "Forgot your password? Use “Email me a link”." : mode === "sign-up" ? "Already have an account? Choose “Sign in”." : "The link works once and expires after a short time."}
        </p>
      </section>

      {devUsers && (
        <section className="auth-dev" aria-labelledby={id + "-dev"}>
          <h2 id={id + "-dev"}>Local development sign-in</h2>
          <p>This server runs with AYLLO_DEV_AUTH=true. Pick a demo neighbor (run <code>npm run seed</code> first). This panel never appears in production.</p>
          <ul>
            {devUsers.map(user => (
              <li key={user.id}>
                <button type="button" disabled={busy} onClick={() => devSignIn(user)}>
                  <b>{user.name}</b>
                  <small>{user.role}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
