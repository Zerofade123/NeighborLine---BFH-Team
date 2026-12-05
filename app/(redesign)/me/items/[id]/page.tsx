import type { Metadata } from "next";

import { ManageItem } from "../../_components/ManageItem";

export const metadata: Metadata = { title: "Manage my item" };

export default async function ManageItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ManageItem id={decodeURIComponent(id)} />;
}
