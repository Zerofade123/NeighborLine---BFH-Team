import type { Metadata } from "next";

import { MyNeeds } from "../_components/MyNeeds";

export const metadata: Metadata = { title: "My needs" };

export default function MyNeedsPage() {
  return <MyNeeds />;
}
