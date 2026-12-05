import type { Metadata } from "next";

import { ItemView } from "../_components/ItemView";

export const metadata: Metadata = { title: "Item" };

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ItemView id={decodeURIComponent(id)} />;
}
