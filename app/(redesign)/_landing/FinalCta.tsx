"use client";

import type { CSSProperties } from "react";

import { Button } from "@/components/ayllo/Button";

import styles from "./landing.module.css";
import { getStartedHref } from "./links";
import { Magnetic, usePauseOffscreen } from "./motion";

/* A row of buildings whose windows light up one after the other as the section comes into view. */
const buildings = [
  { x: 0, width: 150, top: 70, cols: 3, rows: 5 },
  { x: 166, width: 110, top: 120, cols: 2, rows: 4 },
  { x: 292, width: 190, top: 30, cols: 4, rows: 6 },
  { x: 498, width: 130, top: 96, cols: 3, rows: 4 },
  { x: 644, width: 170, top: 54, cols: 3, rows: 5 },
  { x: 830, width: 120, top: 110, cols: 2, rows: 4 },
  { x: 966, width: 154, top: 76, cols: 3, rows: 5 },
];
const HEIGHT = 300;

/** Every window of the street, with a scattered order so they do not light up left to right. */
const panes = buildings.flatMap((building, b) => {
  const paneW = (building.width - 16 * (building.cols + 1)) / building.cols;
  return Array.from({ length: building.cols * building.rows }, (_, index) => {
    const col = index % building.cols;
    const row = Math.floor(index / building.cols);
    return {
      key: b + "-" + index,
      x: building.x + 16 + col * (paneW + 16),
      y: building.top + 18 + row * 40,
      width: paneW,
      order: ((b * 13 + index) * 37) % 61,
    };
  });
});

export function FinalCta() {
  const ref = usePauseOffscreen<HTMLElement>();
  return (
    <section ref={ref} className={`${styles.night} ${styles.final}`} aria-labelledby="landing-final">
      <div className={`${styles.inner} ${styles.finalCopy}`}>
        <h2 id="landing-final" className={styles.finalTitle}>
          Your block already has it.
        </h2>
        <p className={styles.heroLede}>Ask once. Ayllo does the looking, and calls you when a neighbor has it.</p>
        <div className={styles.ctas}>
          <Magnetic>
            <Button href={getStartedHref} variant="primary" size="lg" className={styles.ctaNight}>
              Get started, it’s free
            </Button>
          </Magnetic>
        </div>
      </div>

      <svg className={styles.street} viewBox={`0 0 1120 ${HEIGHT}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
        {buildings.map((building) => (
          <rect key={building.x} className={styles.streetWall} x={building.x} y={building.top} width={building.width} height={HEIGHT - building.top} />
        ))}
        {panes.map((pane) => (
          <rect
            key={pane.key}
            className={styles.streetPane}
            x={pane.x}
            y={pane.y}
            width={pane.width}
            height="24"
            rx="2"
            style={{ "--i": pane.order } as CSSProperties}
          />
        ))}
      </svg>
      <div className={styles.sidewalk} aria-hidden="true" />
    </section>
  );
}
