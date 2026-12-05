"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { Icon, type IconName } from "@/components/ayllo/Icon";
import { ItemCard } from "@/components/ayllo/ItemCard";
import { Section } from "@/components/ayllo/Page";
import { Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { VoiceOrb } from "@/components/ayllo/VoiceOrb";
import { categoryIcon } from "@/lib/client/categories";
import { exampleItems } from "@/lib/client/examples";
import { useSession } from "@/lib/client/hooks";

import { HeroDemo } from "./HeroDemo";
import styles from "./landing.module.css";

/** Quick asks under the voice control. Each opens the typed ask form with the item filled in. */
const quickAsks: { label: string; item: string; category: string }[] = [
  { label: "A textbook for my class", item: "Textbook for my class", category: "books" },
  { label: "Groceries this week", item: "Groceries for this week", category: "food" },
  { label: "A laptop", item: "Laptop", category: "electronics" },
  { label: "A winter coat", item: "Winter coat", category: "clothing" },
];

const steps: { title: string; text: string; icon: IconName }[] = [
  { title: "Ask once", text: "Say or type what you need: a textbook with its course and edition, a coat size, a pantry box.", icon: "mic" },
  { title: "Ayllo watches", text: "New posts are checked for you. Each match comes with the reason it fits and the distance.", icon: "eye" },
  { title: "Pick up nearby", text: "The giver chooses one neighbor. You agree on a public place, like a library entrance.", icon: "pin" },
];

const safety: { title: string; text: string; icon: IconName }[] = [
  { title: "Meet in a public place", text: "A campus library lobby, a student center or a busy spot nearby.", icon: "pin" },
  { title: "No addresses stored", text: "Only your campus or neighborhood, never where you live.", icon: "home" },
  { title: "Report or block anyone", text: "From any post or match, in a couple of taps.", icon: "flag" },
  { title: "Some items are not allowed", text: "No weapons, drugs, medication, alcohol or tobacco. Food stays sealed and unexpired.", icon: "ban" },
];

const SHOWCASE_IDS = ["example-textbook", "example-pantry", "example-calculator", "example-chair"];
const showcase = SHOWCASE_IDS.map((id) => exampleItems.find((item) => item.id === id)).filter((item) => item !== undefined);

/**
 * The signed-out landing. A signed-in visitor is sent to the Matches inbox, and the skeleton
 * stays on screen until the session is known, so nobody sees a flash of the wrong page.
 */
export function Landing() {
  const router = useRouter();
  const { user } = useSession();

  useEffect(() => {
    if (user) router.replace(routes.matches);
  }, [user, router]);

  // undefined: the session is loading. A user: we are on our way to /matches.
  if (user !== null) return <LandingSkeleton />;
  return <LandingView />;
}

function LandingView() {
  const router = useRouter();
  const startTalking = () => router.push(routes.talk);

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="landing-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>For CUNY students and their neighbors</p>
          <h1 id="landing-title" className={`ayllo-display ${styles.title}`}>
            <span className={styles.titleLine}>Ask once.</span> Your neighbors do the rest.
          </h1>
          <p className={styles.subline}>Free textbooks, food and everyday things, shared between CUNY students and neighbors.</p>

          <div className={styles.voice}>
            <VoiceOrb id="landing-talk" state="idle" size="md" label="Tell Ayllo what you need" hideText onPress={startTalking} />
            <div className={styles.voiceText}>
              {/* The orb is the control. Its name is written next to it, and a click on the words presses it too. */}
              <label htmlFor="landing-talk" className={`ayllo-title ${styles.voiceLabel}`}>
                Tell Ayllo what you need
              </label>
              <Link href={routes.ask} className={`ayllo-link ${styles.typeLink}`}>
                or type it
              </Link>
            </div>
          </div>

          <div className={styles.quick}>
            <p className={styles.quickLabel} id="landing-quick">
              Or start with
            </p>
            <ul className={styles.quickList} aria-labelledby="landing-quick">
              {quickAsks.map((ask) => (
                <li key={ask.label}>
                  <Link href={routes.ask + "?item=" + encodeURIComponent(ask.item)} className={styles.quickChip}>
                    <Icon name={categoryIcon(ask.category)} size="sm" />
                    <span>{ask.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.give}>
            <span className={styles.giveText}>Have something to pass on?</span>
            <Button href={routes.give} variant="secondary" iconStart="gift">
              Give an item
            </Button>
          </div>

          <p className={styles.trust}>
            <Icon name="shield" size="sm" />
            <span>Always free. Phone optional. Calls only if you opt in.</span>
          </p>
        </div>

        <div className={styles.heroDemo}>
          <HeroDemo />
        </div>
      </section>

      <Section title="How it works" className={styles.section}>
        <ol className={styles.steps}>
          {steps.map((step, index) => (
            <li key={step.title} className={styles.step}>
              <span className={styles.stepTop}>
                <span className={styles.stepNumber} aria-hidden="true">
                  {index + 1}
                </span>
                <span className={styles.stepIcon} aria-hidden="true">
                  <Icon name={step.icon} size="lg" />
                </span>
              </span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepText}>{step.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <section className={styles.safety} aria-labelledby="landing-safety">
        <h2 id="landing-safety" className="ayllo-sr-only">
          Staying safe
        </h2>
        <ul className={styles.safetyList}>
          {safety.map((point) => (
            <li key={point.title} className={styles.safetyItem}>
              <span className={styles.safetyIcon} aria-hidden="true">
                <Icon name={point.icon} />
              </span>
              <span className={styles.safetyText}>
                <strong>{point.title}</strong>
                <span>{point.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <Section
        title="What neighbors give"
        description="Examples of what gets posted near campus. Everything on Ayllo is free."
        action={
          <Button href={routes.board} variant="quiet" iconEnd="arrow">
            See the board
          </Button>
        }
        className={styles.section}
      >
        <ul className={styles.items}>
          {showcase.map((item) => (
            <li key={item.id}>
              <ItemCard item={item} href={routes.board} />
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

/** Same footprint as the hero, shown while the session loads. */
export function LandingSkeleton() {
  return (
    <SkeletonGroup label="Loading Ayllo" className={styles.page}>
      <div className={styles.hero}>
        <div className={styles.heroCopy}>
          <Skeleton width="45%" />
          <div className={styles.skeletonTitle}>
            <Skeleton variant="block" width="92%" height="var(--text-display)" />
            <Skeleton variant="block" width="70%" height="var(--text-display)" />
          </div>
          <Skeleton width="80%" />
          <div className={styles.voice}>
            <Skeleton variant="circle" width="var(--space-12)" height="var(--space-12)" />
            <div className={styles.voiceText}>
              <Skeleton width="var(--space-12)" />
              <Skeleton width="var(--space-8)" />
            </div>
          </div>
          <Skeleton variant="block" width="85%" height="var(--control-sm)" />
        </div>
        <div className={styles.heroDemo}>
          <Skeleton variant="block" width="100%" height="calc(var(--space-12) * 4)" />
        </div>
      </div>
    </SkeletonGroup>
  );
}
