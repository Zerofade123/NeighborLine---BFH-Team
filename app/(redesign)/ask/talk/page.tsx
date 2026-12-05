import type { Metadata } from "next";

import { TalkScreen } from "./_components/TalkScreen";

export const metadata: Metadata = {
  title: "Talk to Ayllo",
  description: "Say what you need. Ayllo asks one short question at a time and writes your request for you to check.",
};

/** /ask/talk: the signature screen. The shell hides the tab bar and the footer here. */
export default function TalkPage() {
  return <TalkScreen />;
}
