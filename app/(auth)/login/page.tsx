import { redirect } from "next/navigation";
import { authConfigured, devAuthEnabled, getUser, safeNextPath } from "../../../lib/platform/auth";
import devUsers from "../../../lib/platform/dev-users.json";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

const linkErrors: Record<string, string> = {
  link: "That sign-in link has expired or was already used. Ask for a new one below, and open it in this same browser.",
  unavailable: "Sign-in is unavailable right now. Please try again in a moment.",
};

type Search = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function LoginPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const next = safeNextPath(one(params.next));
  if (await getUser()) redirect(next);
  const error = linkErrors[one(params.error) || ""] || "";
  return (
    <main className="auth-page">
      <div className="auth-card">
        {/* A plain link on purpose: "/" has its own root layout, so this must be a full page load. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="auth-brand" href="/" aria-label="Ayllo home">
          <span className="auth-brand-mark" aria-hidden="true">a</span>ayllo
        </a>
        <LoginForm
          next={next}
          initialError={error}
          initialMode={error ? "link" : "sign-in"}
          configured={authConfigured()}
          devUsers={devAuthEnabled() ? devUsers.map(({ id, name, email, role }) => ({ id, name, email, role })) : null}
        />
      </div>
    </main>
  );
}
