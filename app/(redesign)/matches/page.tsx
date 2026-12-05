import type { Metadata } from "next";

import { DefaultMatch } from "./_components/DefaultMatch";

export const metadata: Metadata = { title: "Matches" };

/** The inbox. The list comes from the layout; here, the first match fills the detail pane on desktop. */
export default function MatchesPage() {
  return <DefaultMatch />;
}
