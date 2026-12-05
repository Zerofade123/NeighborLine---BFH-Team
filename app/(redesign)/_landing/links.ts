import { loginHref } from "@/lib/client/session";

/**
 * The one call to action of the landing: create an account, then land on /welcome (area and
 * optional phone). Written so it works with both signatures of loginHref (with or without `mode`).
 */
export const getStartedHref = loginHref("/welcome") + "&mode=signup";
