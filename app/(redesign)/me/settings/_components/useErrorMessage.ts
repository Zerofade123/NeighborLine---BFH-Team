"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { toApiError } from "@/lib/client/api";
import { loginHref } from "@/lib/client/session";

/**
 * Turns a failed call into a message to show. A 401 sends the person to sign in
 * and comes back to Settings afterwards.
 */
export function useErrorMessage(): (error: unknown, fallback?: string) => string {
  const router = useRouter();
  return useCallback(
    (error: unknown, fallback = "That didn't work. Please try again.") => {
      const apiError = toApiError(error);
      if (apiError.signIn) router.push(loginHref(routes.settings));
      return apiError.message || fallback;
    },
    [router],
  );
}
