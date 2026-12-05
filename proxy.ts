// Next.js 16 proxy (formerly middleware). Its only job: refresh an expiring Supabase session
// before a page renders, because Server Components cannot write cookies themselves.
// API routes verify and refresh the session on their own, so they are not matched here.
import type { NextRequest } from "next/server";
import { refreshSession } from "./lib/platform/auth";

export function proxy(request: NextRequest) {
  return refreshSession(request);
}

export const config = {
  matcher: [
    // Pages only: skip the API, Next internals and static files.
    "/((?!api/|_next/|images/|favicon.svg|.*\\.(?:html|js|css|svg|png|jpg|jpeg|webp|wav|ico|txt|map)$).*)",
  ],
};
