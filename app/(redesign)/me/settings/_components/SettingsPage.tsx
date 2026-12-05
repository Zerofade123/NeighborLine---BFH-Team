"use client";

import { PageHeader } from "@/components/ayllo/Page";
import { SignInGate } from "@/components/ayllo/SignInGate";
import { MeNav } from "@/components/ayllo/SubNav";
import { areaLine } from "@/lib/client/format";
import { useMine, useSession } from "@/lib/client/hooks";

import styles from "../page.module.css";
import { AccountSection } from "./AccountSection";
import { AreaSection } from "./AreaSection";
import { BlockedSection } from "./BlockedSection";
import { CallsSection } from "./CallsSection";
import { PhoneSection } from "./PhoneSection";
import { SectionError } from "./SectionState";

/** /me/settings: My area, phone and calls, call history, blocked neighbors, account. */
export function SettingsPage() {
  const { error, refresh } = useSession();
  // A failed session load is not "signed out": say so and offer a retry.
  if (error && !error.signIn && error.status !== 401) {
    return (
      <>
        <PageHeader title="My activity" />
        <SectionError title="Your settings didn't load" message={error.message} onRetry={() => void refresh()} />
      </>
    );
  }
  return (
    <SignInGate title="Sign in to see your settings" description="Your area, phone and call choices are private to your account.">
      <Settings />
    </SignInGate>
  );
}

function Settings() {
  const { user } = useSession();
  const mine = useMine();
  const waitingRequests = mine.data?.incoming.filter((request) => request.state === "pending").length;
  const openNeeds = mine.data?.needs.filter((need) => need.status === "open").length;

  return (
    <>
      <PageHeader title="My activity" description={areaLine(user) || "Set your campus or neighborhood so Ayllo can find matches near you."} />
      <MeNav waitingRequests={waitingRequests} openNeeds={openNeeds} />
      <div className={styles.layout}>
        <div className={styles.column}>
          <div id="area" className={styles.anchor}>
            <AreaSection />
          </div>
          <div id="phone" className={styles.anchor}>
            <PhoneSection />
          </div>
        </div>
        <div className={styles.column}>
          <div id="calls" className={styles.anchor}>
            <CallsSection />
          </div>
          <div id="blocked" className={styles.anchor}>
            <BlockedSection />
          </div>
          <div id="account" className={styles.anchor}>
            <AccountSection />
          </div>
        </div>
      </div>
    </>
  );
}
