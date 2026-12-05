"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { useSession } from "@/lib/client/hooks";

import { Audiences } from "./Audiences";
import { CallScene } from "./CallScene";
import { FinalCta } from "./FinalCta";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";
import styles from "./landing.module.css";
import { Problem } from "./Problem";
import { WaysToAsk } from "./WaysToAsk";

/*
  The signed-out landing, direction "Windows": the neighborhood as a New York building at night,
  where every window is a neighbor. The page renders at once, without waiting for the client
  session, so the hero paints fast; a signed-in visitor is moved on to /board as soon as the
  session is known.

  Motion: CSS keyframes and SVG only, no library. Loops pause off screen (motion.tsx) and with the
  "Pause animations" button; reveals use CSS scroll-driven animations where the browser has them.
  With reduced motion, every scene shows its final frame.
*/
export function Landing() {
  const router = useRouter();
  const { user } = useSession();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (user) router.replace(routes.board);
  }, [user, router]);

  return (
    <div className={styles.page} data-paused={paused || undefined}>
      <Hero paused={paused} onTogglePause={() => setPaused((value) => !value)} />
      <Problem />
      <HowItWorks />
      <WaysToAsk />
      <CallScene />
      <Audiences />
      <FinalCta />
    </div>
  );
}
