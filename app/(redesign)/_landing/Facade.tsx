import type { CSSProperties } from "react";

import { Icon } from "@/components/ayllo/Icon";

import styles from "./landing.module.css";

/*
  The signature of the landing: a New York building at night. Every window is a neighbor.
  One 12 s loop tells the whole promise: your window lights up when you ask for a winter coat,
  a neighbor's window lights up when they post one, a thread joins the two, your phone rings,
  you are connected to the giver, and you pick it up in a public place.
  Pure SVG and CSS keyframes (landing.module.css, "Facade"). Without motion, the last frame is drawn.
  The drawing is decoration for assistive technology; the figcaption tells the same story.
*/

const COLS = 5;
const ROWS = 4;
const YOU = { col: 1, row: 3 };
const GIVER = { col: 4, row: 0 };

/** Neighbors' lamps that come and go, with their own rhythm. Fixed, so the server and the client agree. */
const LAMPS: Record<string, { delay: number; length: number }> = {
  "0-1": { delay: 0, length: 9 },
  "2-0": { delay: 2.5, length: 11 },
  "3-2": { delay: 1.2, length: 8 },
  "0-3": { delay: 4, length: 10 },
  "2-2": { delay: 6, length: 12 },
  "4-2": { delay: 3.3, length: 9 },
  "1-0": { delay: 7, length: 11 },
  "3-1": { delay: 5.4, length: 13 },
};

const windowX = (col: number) => 96 + col * 80;
const windowY = (row: number) => 150 + row * 86;

const windows = Array.from({ length: COLS * ROWS }, (_, index) => {
  const col = index % COLS;
  const row = Math.floor(index / COLS);
  const key = col + "-" + row;
  const role = col === YOU.col && row === YOU.row ? "you" : col === GIVER.col && row === GIVER.row ? "giver" : LAMPS[key] ? "lamp" : "dark";
  return { key, x: windowX(col), y: windowY(row), role, lamp: LAMPS[key] };
});

const bricks = Array.from({ length: 26 }, (_, index) => 140 + index * 14);

export function Facade() {
  const youX = windowX(YOU.col) + 24;
  const youY = windowY(YOU.row) + 31;
  return (
    <figure className={styles.facade}>
      <svg className={styles.facadeArt} viewBox="0 0 560 620" aria-hidden="true" focusable="false">
        {/* The city behind */}
        <g className={styles.skyline}>
          <rect x="0" y="300" width="70" height="320" />
          <rect x="22" y="250" width="40" height="60" />
          <rect x="494" y="270" width="66" height="350" />
          <rect x="520" y="226" width="30" height="60" />
        </g>

        {/* Water tower */}
        <g className={styles.shade}>
          <rect x="128" y="94" width="6" height="30" />
          <rect x="170" y="94" width="6" height="30" />
          <rect x="120" y="46" width="64" height="50" rx="4" />
          <path d="M114 48 152 18 190 48Z" />
        </g>

        {/* The building */}
        <rect className={styles.wall} x="66" y="124" width="428" height="496" />
        <g className={styles.bricks}>
          {bricks.map((y) => (
            <line key={y} x1="66" x2="494" y1={y} y2={y} />
          ))}
        </g>
        <rect className={styles.shade} x="56" y="112" width="448" height="18" />

        {/* Windows */}
        {windows.map((pane) => (
          <g key={pane.key}>
            <rect className={styles.shade} x={pane.x - 4} y={pane.y - 4} width="56" height="70" rx="4" />
            <rect
              className={styles.pane}
              data-role={pane.role}
              x={pane.x}
              y={pane.y}
              width="48"
              height="62"
              rx="2"
              style={pane.lamp ? ({ "--lamp-delay": pane.lamp.delay + "s", "--lamp-length": pane.lamp.length + "s" } as CSSProperties) : undefined}
            />
            <line className={styles.mullion} x1={pane.x} x2={pane.x + 48} y1={pane.y + 31} y2={pane.y + 31} />
            {pane.role === "you" || pane.role === "giver" ? (
              <rect className={styles.halo} data-role={pane.role} x={pane.x - 10} y={pane.y - 10} width="68" height="82" rx="8" />
            ) : null}
          </g>
        ))}

        {/* Fire escape */}
        <g className={styles.iron}>
          {[0, 1, 2, 3].map((row) => {
            const y = windowY(row) + 66;
            return (
              <g key={row}>
                <line x1="404" x2="474" y1={y} y2={y} strokeWidth="4" />
                <line x1="404" x2="474" y1={y - 14} y2={y - 14} strokeWidth="2" />
                {row < 3 ? <line x1="410" x2="468" y1={y} y2={y + 72} strokeWidth="3" /> : null}
              </g>
            );
          })}
        </g>

        {/* Ground floor, door and stoop */}
        <rect className={styles.shade} x="66" y="500" width="428" height="120" />
        <rect className={styles.doorFrame} x="246" y="512" width="68" height="94" rx="34" />
        <rect className={styles.door} x="252" y="520" width="56" height="86" rx="28" />
        <rect className={styles.stoop} x="226" y="606" width="108" height="14" />

        {/* The match: a thread from the giver's window to yours, and your phone ringing */}
        <path className={styles.thread} d={`M440 181 C380 250 270 300 ${youX} ${youY - 9}`} pathLength={1} />
        <g className={styles.rings}>
          <circle cx={youX} cy={youY} r="40" />
          <circle cx={youX} cy={youY} r="40" />
        </g>
      </svg>

      <p className={`${styles.bubble} ${styles.askBubble}`} aria-hidden="true">
        <span className={styles.bubbleOrb} />
        <span>“A winter coat, size M?”</span>
      </p>

      <p className={`${styles.bubble} ${styles.giverBubble}`} aria-hidden="true">
        {/* A drawing from public/demo, decorative here. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo/coat.svg" alt="" width={32} height={40} className={styles.bubbleThumb} />
        <span>
          A neighbor posted
          <br />
          <strong>Winter coat, size M</strong>
        </span>
      </p>

      <p className={styles.status} aria-hidden="true">
        <span className={styles.statusIcon}>
          <Icon name="phone" size="sm" />
        </span>
        <span className={styles.statusLines}>
          <span className={styles.statusCalling}>Ayllo is calling you</span>
          <span className={styles.statusConnected}>You said yes: connected to the giver</span>
          <span className={styles.statusPickup}>Pick it up in a public place</span>
        </span>
      </p>

      <figcaption className="ayllo-sr-only">
        A building at night. Your window lights up when you ask for a winter coat, size M. A neighbor&apos;s window lights up when they post one. Ayllo calls
        you, connects you to the giver, and you pick it up in a public place.
      </figcaption>
    </figure>
  );
}
