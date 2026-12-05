"use client";

import { useEffect, useState } from "react";
import { PageHeader, Section } from "@/components/ayllo/Page";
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
        <PageHeader title="Settings" />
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
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => {
    const revealHistory = () => { if (window.location.hash === "#calls") setHistoryOpen(true); };
    revealHistory();
    window.addEventListener("hashchange", revealHistory);
    return () => window.removeEventListener("hashchange", revealHistory);
  }, []);
  const { user } = useSession();
  const mine = useMine();
  const waitingRequests = mine.data?.incoming.filter((request) => request.state === "pending").length;
  const openNeeds = mine.data?.needs.filter((need) => need.status === "open").length;

  return (
    <>
      <PageHeader title="Settings" description="Manage your neighborhood, optional phone introductions, and privacy. Each change is saved in its own section." />
      <MeNav waitingRequests={waitingRequests} openNeeds={openNeeds} />
      <nav className={styles.shortcuts} aria-label="Settings sections">
        <a href="#essentials">Account & neighborhood</a>
        <a href="#phone">Phone & calls · optional</a>
        <a href="#blocked">Privacy</a>
      </nav>
      <div id="essentials" className={styles.anchor}>
        <Section title="Your essentials" description={areaLine(user) ? "Your area: " + areaLine(user) : "Start by saving your campus or neighborhood so matches can be nearby."}>
          <div className={styles.layout}>
            <div id="area" className={styles.anchor}>
              <AreaSection />
            </div>
            <div id="account" className={styles.anchor}>
              <AccountSection />
            </div>
          </div>
        </Section>
      </div>
      <div id="phone" className={styles.anchor}>
        <Section title="Phone introductions · optional" description="You can browse, give, request, and arrange pickup without a phone number. These controls manage telephone calls; the Talk to Ayllo orb controls your browser microphone separately.">
          <PhoneSection />
          <details id="calls" className={`${styles.history} ${styles.anchor}`} open={historyOpen} onToggle={(event) => setHistoryOpen(event.currentTarget.open)}>
            <summary>View call history</summary>
            {historyOpen ? <CallsSection /> : null}
          </details>
        </Section>
      </div>
      <div id="blocked" className={styles.anchor}>
        <Section title="Privacy & safety" description="Control which neighbors can interact with you.">
          <BlockedSection />
        </Section>
      </div>
    </>
  );
}
