"use client";

import { Card } from "@/components/ayllo/Card";
import { PageHeader, Section } from "@/components/ayllo/Page";
import type { PhoneProfileResult, VoiceConfig } from "@/lib/client/types";

import styles from "../page.module.css";
import { PhonePanel } from "./PhonePanel";
import card from "./settings.module.css";

const off: VoiceConfig = { enabled: false, verificationReady: false, demoVerification: false, mode: "off", message: "Phone introductions are being connected. No automated calls are being placed." };
const demo: VoiceConfig = { enabled: false, verificationReady: true, demoVerification: true, mode: "test", message: "Phone introductions are being connected. No automated calls are being placed." };
const live: VoiceConfig = { enabled: true, verificationReady: true, demoVerification: false, mode: "test", message: "Phone introductions are enabled for agreed test numbers only." };
const blank = { firstName: "Maya", verified: false, phoneMasked: "", pendingMasked: "", hasPending: false, recipientConsent: false, giverConsent: false, paused: true };

const states: { title: string; result: PhoneProfileResult }[] = [
  { title: "Service off", result: { config: off, profile: blank } },
  { title: "No number (demo verification)", result: { config: demo, profile: blank } },
  { title: "Code sent", result: { config: live, profile: { ...blank, hasPending: true, pendingMasked: "+1 ••• ••• 0123" } } },
  { title: "Verified", result: { config: live, profile: { ...blank, verified: true, phoneMasked: "+1 ••• ••• 0123", recipientConsent: true, paused: false } } },
];

const noop = async () => {};

/** Static previews of PhonePanel. Every action is disabled by `preview`. */
export function PhonePreview() {
  return (
    <>
      <PageHeader title="Phone states" description="Development preview. Nothing here sends a text or places a call." />
      <div className={styles.layout}>
        {[states.slice(0, 2), states.slice(2)].map((column, index) => (
          <div key={index} className={styles.column}>
            {column.map((state) => (
              <Section key={state.title} title={state.title} headingLevel={2}>
                <Card as="div" className={card.card}>
                  <PhonePanel result={state.result} accountName="Maya" onChanged={noop} preview />
                </Card>
              </Section>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
