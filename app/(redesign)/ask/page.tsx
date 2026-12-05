import type { Metadata } from "next";

import { AskView } from "./_components/AskView";

export const metadata: Metadata = {
  title: "Ask for an item",
  description: "Ask once for a textbook, groceries, a laptop or a winter coat. Ayllo checks every new post for you.",
};

/** /ask: talk to Ayllo or type the request. `?item=` prefills "What do you need" (from the board's "Ask for it"). */
export default async function AskPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { item } = await searchParams;
  const initialItem = (Array.isArray(item) ? item[0] : item) ?? "";
  return <AskView initialItem={initialItem.trim().slice(0, 200)} />;
}
