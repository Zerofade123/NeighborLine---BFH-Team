import type { Metadata } from "next";

import { MatchDetail } from "../_components/MatchDetail";

export const metadata: Metadata = { title: "Match" };

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MatchDetail id={decodeURIComponent(id)} headingLevel={1} />;
}
