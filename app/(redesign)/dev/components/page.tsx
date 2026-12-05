import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Gallery } from "./Gallery";

export const metadata: Metadata = {
  title: "Component gallery",
  robots: { index: false, follow: false },
};

/** Every component of the redesign in every state, with realistic fixtures. Not linked from the product. */
export default function ComponentGalleryPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
