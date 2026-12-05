import { confirmEmail } from "../../../lib/platform/auth";

export const dynamic = "force-dynamic";

// GET /auth/confirm?token_hash=...&type=...&next=...  (or ?code=... with the default email template)
export function GET(request: Request) {
  return confirmEmail(request);
}
