"use client";

import { MatchDetail } from "./MatchDetail";
import { useIsDesktop } from "./useInbox";

/** On /matches the first match is selected by default, beside the list. Phones only see the list. */
export function DefaultMatch() {
  const desktop = useIsDesktop();
  return <MatchDetail headingLevel={2} markAsRead={desktop} />;
}
