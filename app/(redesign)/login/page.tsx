import type { Metadata } from "next";

import { authConfigured, devAuthEnabled, safeNextPath } from "@/lib/platform/auth";
import devUsers from "@/lib/platform/dev-users.json";

import { LoginView, type DevUser } from "./LoginView";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Ayllo to see your matches, ask for something or give an item.",
};

/** Errors sent back here by /auth/confirm when an emailed link cannot be used. */
const linkErrors: Record<string, string> = {
  link: "That sign-in link has expired or was already used. Ask for a new one below, and open it in this same browser.",
  unavailable: "Sign-in is unavailable right now. Please try again in a moment.",
};

type Search = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * /login. The server part only reads the query and two server settings (is email sign-in
 * connected, is local development sign-in allowed); every sign-in goes through /api/auth/*.
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const rawNext = one(params.next);
  // Preserve the action the person started. A general sign-in opens neutral browsing.
  const next = rawNext ? safeNextPath(rawNext) : "/board";
  const dev: DevUser[] | null = devAuthEnabled() ? devUsers.map(({ id, name, email, role }) => ({ id, name, email, role })) : null;
  return (
    <LoginView
      next={next}
      linkError={linkErrors[one(params.error) || ""] || ""}
      signedOut={one(params.signedOut) === "1"}
      configured={authConfigured()}
      devUsers={dev}
    />
  );
}
