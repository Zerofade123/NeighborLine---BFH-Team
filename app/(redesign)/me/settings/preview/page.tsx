import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PhonePreview } from "../_components/PhonePreview";

export const metadata: Metadata = { title: "Phone states preview", robots: { index: false } };

/**
 * Development only: the four phone states side by side, with static data, for design review.
 * Fixture mode has only "calls off", and the other states need a real text message to reach.
 * Nothing on this page sends a request.
 */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <PhonePreview />;
}
