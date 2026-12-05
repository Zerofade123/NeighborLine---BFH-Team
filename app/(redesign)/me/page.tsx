import type { Metadata } from "next";

import { MyItems } from "./_components/MyItems";

export const metadata: Metadata = { title: "My activity: Giving" };

export default function MyItemsPage() {
  return <MyItems />;
}
