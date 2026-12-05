"use client";

import { Card } from "@/components/ayllo/Card";
import { Section } from "@/components/ayllo/Page";
import { usePhoneProfile, useSession } from "@/lib/client/hooks";

import { PhonePanel } from "./PhonePanel";
import { SectionError, SectionLoading } from "./SectionState";
import styles from "./settings.module.css";

/** Phone and calls: optional, off by default, every call needs an explicit opt-in. */
export function PhoneSection() {
  const { user } = useSession();
  const phone = usePhoneProfile();

  return (
    <Section title="Your phone & call preferences" headingLevel={3} description="First verify your number. Then choose when Ayllo may call you, and unpause calls only if you want introductions.">
      {phone.error && !phone.data ? (
        <SectionError title="Your phone settings didn't load" message={phone.error.message} onRetry={phone.refresh} />
      ) : (
        <Card as="div" className={styles.card}>
          {phone.data ? (
            <PhonePanel result={phone.data} accountName={user?.name ?? ""} onChanged={phone.refresh} />
          ) : (
            <SectionLoading label="Loading your phone settings" />
          )}
        </Card>
      )}
    </Section>
  );
}
