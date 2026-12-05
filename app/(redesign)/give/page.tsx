import type { Metadata } from "next";

import { GiveView } from "./_components/GiveView";

export const metadata: Metadata = {
  title: "Give an item",
  description: "Post one item with a photo. Ayllo shows it to the neighbors who asked for it.",
};

/** /give: photo first, a few fields, a preview, then post. Needs an account. */
export default function GivePage() {
  return <GiveView />;
}
