"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ayllo/Button";
import { Card, Notice } from "@/components/ayllo/Card";
import { Field } from "@/components/ayllo/Field";
import { Icon } from "@/components/ayllo/Icon";
import { Input } from "@/components/ayllo/Input";
import { Container } from "@/components/ayllo/Page";
import { TabPanel, Tabs } from "@/components/ayllo/Tabs";
import { post, toApiError } from "@/lib/client/api";
import { resetClientData, useSession } from "@/lib/client/hooks";
import { signIn } from "@/lib/client/session";
import type { Ok, SignUpResult } from "@/lib/client/types";

import styles from "./login.module.css";

export interface DevUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface LoginViewProps {
  /** Where to go after signing in: a same-origin path, already checked by the server. */
  next: string;
  /** A broken or expired email link, reported by /auth/confirm. */
  linkError: string;
  /** /login?signedOut=1 */
  signedOut: boolean;
  /** False when the server has no email sign-in settings. */
  configured: boolean;
  /** Demo neighbors for local development sign-in, null everywhere else. */
  devUsers: DevUser[] | null;
}

type Mode = "sign-in" | "sign-up";
type Busy = Mode | "link" | "dev" | null;
type Message = { tone: "success" | "danger" | "info"; text: string };
type Errors = Partial<Record<"name" | "email" | "password", string>>;

const tabs = [
  { id: "sign-in", label: "Sign in" },
  { id: "sign-up", label: "Create account" },
] as const;

const copy: Record<Mode, { title: string; lead: string }> = {
  "sign-in": { title: "Welcome back", lead: "Sign in to see your matches, ask for something or give an item." },
  "sign-up": { title: "Join your neighbors", lead: "Create a free account. Your email is never shown to neighbors." },
};

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function LoginView({ next, linkError, signedOut, configured, devUsers }: LoginViewProps) {
  const router = useRouter();
  const { user } = useSession();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<Message | null>(
    linkError ? { tone: "danger", text: linkError } : signedOut ? { tone: "info", text: "You’re signed out." } : null,
  );
  const messageRef = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);

  // Already signed in: go straight on.
  useEffect(() => {
    if (user && !leaving.current) {
      leaving.current = true;
      router.replace(next);
    }
  }, [user, next, router]);

  // Move focus to a new message, so screen readers and keyboard users land on it.
  function show(nextMessage: Message) {
    setMessage(nextMessage);
    window.requestAnimationFrame(() => messageRef.current?.focus());
  }

  function choose(nextMode: Mode) {
    setMode(nextMode);
    setErrors({});
    setMessage(null);
  }

  function finish() {
    leaving.current = true;
    resetClientData();
    router.replace(next);
  }

  function checkEmail(): string | undefined {
    const value = email.trim();
    if (!value) return "Enter your email.";
    if (!EMAIL.test(value)) return "Enter a valid email address, like name@example.com.";
    return undefined;
  }

  async function onSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const found: Errors = { email: checkEmail(), password: password ? undefined : "Enter your password." };
    setErrors(found);
    if (found.email || found.password) return;
    setBusy("sign-in");
    setMessage(null);
    try {
      await signIn({ email: email.trim(), password });
      finish();
    } catch (error) {
      setBusy(null);
      show({ tone: "danger", text: toApiError(error).message });
    }
  }

  async function onMagicLink() {
    if (busy) return;
    const emailError = checkEmail();
    setErrors({ email: emailError ? emailError + " We send the link there." : undefined });
    if (emailError) return;
    setBusy("link");
    setMessage(null);
    try {
      // `next` rides along so the emailed link brings the person back to the page they wanted.
      await post<Ok>("auth/magic-link", { email: email.trim(), next });
      setBusy(null);
      show({ tone: "success", text: "If an account exists for this email, a sign-in link is on its way." });
    } catch (error) {
      setBusy(null);
      show({ tone: "danger", text: toApiError(error).message });
    }
  }

  async function onSignUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const found: Errors = {
      name: name.trim() ? undefined : "Add your first name.",
      email: checkEmail(),
      password: password.length >= 8 ? undefined : "Choose a password of at least 8 characters.",
    };
    setErrors(found);
    if (found.name || found.email || found.password) return;
    setBusy("sign-up");
    setMessage(null);
    try {
      const result = await post<SignUpResult>("auth/sign-up", { email: email.trim(), password, name: name.trim(), next });
      if (result.needsConfirmation) {
        setBusy(null);
        setPassword("");
        show({ tone: "success", text: "Check your email. Open the link we sent to finish creating your account." });
        return;
      }
      finish();
    } catch (error) {
      setBusy(null);
      show({ tone: "danger", text: toApiError(error).message });
    }
  }

  async function onDevSignIn(person: DevUser) {
    if (busy) return;
    setBusy("dev");
    setMessage(null);
    try {
      await post<Ok>("auth/dev-sign-in", { id: person.id, name: person.name, email: person.email });
      finish();
    } catch (error) {
      setBusy(null);
      show({ tone: "danger", text: toApiError(error).message });
    }
  }

  const { title, lead } = copy[mode];

  return (
    <Container size="narrow" className={styles.page}>
      <Card className={styles.card}>
        <header className={styles.header}>
          <h1 className="ayllo-heading">{title}</h1>
          <p className={styles.lead}>{lead}</p>
        </header>

        <div ref={messageRef} tabIndex={-1} className={styles.message}>
          {message ? (
            <Notice tone={message.tone} role={message.tone === "danger" ? "alert" : "status"}>
              {message.text}
            </Notice>
          ) : null}
          {!configured && !message ? (
            <Notice tone="warning">Email sign-in is not connected on this server yet. The Supabase settings are missing.</Notice>
          ) : null}
        </div>

        <Tabs label="Sign in or create an account" idBase="login" tabs={tabs} value={mode} onChange={choose} fill />

        <TabPanel idBase="login" id="sign-in" active={mode === "sign-in"} className={styles.panel}>
          <form className={styles.form} onSubmit={onSignIn} noValidate>
            <Field label="Email" error={errors.email}>
              <Input
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Field label="Password" error={errors.password}>
              <Input
                type="password"
                name="password"
                autoComplete="current-password"
                maxLength={72}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
            <Button type="submit" variant="primary" size="lg" fullWidth loading={busy === "sign-in"} disabled={!!busy && busy !== "sign-in"}>
              Sign in
            </Button>
          </form>

          <div className={styles.or}>
            <span>or</span>
          </div>

          <div className={styles.link}>
            <Button variant="secondary" fullWidth loading={busy === "link"} disabled={!!busy && busy !== "link"} onClick={onMagicLink}>
              Email me a link to sign in
            </Button>
            <p className={styles.hint}>No password needed. We use the email above. Open the link in this browser.</p>
          </div>

          <p className={styles.switch}>
            New to Ayllo?{" "}
            <button type="button" className={`ayllo-link ${styles.switchButton}`} onClick={() => choose("sign-up")}>
              Create an account
            </button>
          </p>
        </TabPanel>

        <TabPanel idBase="login" id="sign-up" active={mode === "sign-up"} className={styles.panel}>
          <form className={styles.form} onSubmit={onSignUp} noValidate>
            <Field label="First name" hint="Shown to neighbors on your posts and requests." error={errors.name}>
              <Input type="text" name="name" autoComplete="given-name" maxLength={50} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Email" error={errors.email}>
              <Input
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Field label="Password" hint="At least 8 characters." error={errors.password}>
              <Input
                type="password"
                name="new-password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
            <Button type="submit" variant="primary" size="lg" fullWidth loading={busy === "sign-up"} disabled={!!busy && busy !== "sign-up"}>
              Create account
            </Button>
          </form>

          <p className={styles.switch}>
            Already have an account?{" "}
            <button type="button" className={`ayllo-link ${styles.switchButton}`} onClick={() => choose("sign-in")}>
              Sign in
            </button>
          </p>
        </TabPanel>

        <p className={styles.trust}>
          <Icon name="shield" size="sm" />
          <span>Phone optional. Calls only if you opt in.</span>
        </p>
      </Card>

      {devUsers ? (
        <section className={styles.dev} aria-labelledby="login-dev">
          <h2 id="login-dev" className={styles.devTitle}>
            Local development sign-in
          </h2>
          <p className={styles.devLead}>
            This server runs with AYLLO_DEV_AUTH=true. Pick a demo neighbor (run <code>npm run seed</code> first). This panel never appears in production.
          </p>
          <ul className={styles.devList}>
            {devUsers.map((person) => (
              <li key={person.id}>
                <button type="button" className={styles.devButton} disabled={!!busy} onClick={() => onDevSignIn(person)}>
                  <strong>{person.name}</strong>
                  <span>{person.role}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Container>
  );
}
