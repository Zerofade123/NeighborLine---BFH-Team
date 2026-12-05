import type { ReactNode } from "react";

import { InboxLayout } from "./_components/InboxLayout";

/** /matches and /matches/[id] share the inbox frame, so the list stays mounted while the detail changes. */
export default function MatchesLayout({ children }: { children: ReactNode }) {
  return <InboxLayout>{children}</InboxLayout>;
}
