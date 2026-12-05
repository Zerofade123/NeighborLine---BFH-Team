import type { ReactNode, SVGProps } from "react";

import styles from "./Icon.module.css";
import { cx } from "./cx";

/*
  The Ayllo icon set: 24 px grid, 1.8 px round strokes, no fills.
  The first block is ported from frontend/app.js; the second block is new for the redesign.
*/
const paths = {
  // Ported from the current interface
  heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />,
  camera: (
    <>
      <path d="M14 4h-4L8 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-4Z" />
      <circle cx="12" cy="13" r="4" />
    </>
  ),
  box: (
    <>
      <path d="m12 3 9 5v10l-9 5-9-5V8Z" />
      <path d="m3 8 9 5 9-5M12 13v10M8 5l9 5" />
    </>
  ),
  furniture: <path d="M5 10V4h14v6M3 10h4v6h10v-6h4v10H3ZM5 20v2m14-2v2" />,
  clothing: <path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4c0 4-8 4-8 0Z" />,
  books: <path d="M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3ZM12 6v16M6 8h3m6 0h3M6 12h3m6 0h3" />,
  food: <path d="M3 9h18l-2 12H5ZM7 9l3-6m7 6-3-6M8 12v5m4-5v5m4-5v5" />,
  kitchen: <path d="M5 11h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4ZM2 11h20M9 7V4m3 3V3m3 4V4" />,
  garden: <path d="M12 22V10M12 16C2 16 3 5 3 5s10 0 9 11ZM12 11C11 2 21 2 21 2s1 10-9 9Z" />,
  kids: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 16s3 3 6 0M8 10h.01M16 10h.01M9 3s5 4 6 0" />
    </>
  ),
  skills: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 3" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="m16 16 5 5" />
    </>
  ),
  bag: <path d="M4 7h16l1 14H3ZM8 7V5a4 4 0 0 1 8 0v2M8 11s4 4 8 0" />,
  phone: <path d="M6 3H3v4c0 8 6 14 14 14h4v-5l-5-2-2 3c-3-1-6-4-7-7l3-2-2-5Z" />,
  volume: <path d="M3 9h4l5-5v16l-5-5H3ZM16 8s4 4 0 8m3-11s7 7 0 14" />,
  check: <path d="m5 12 4 4 10-10" />,
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
  micOff: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3M3 3l18 18" />
    </>
  ),
  bell: <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7ZM10 20a2 2 0 0 0 4 0" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.01" />
    </>
  ),
  sort: <path d="M4 7h16M7 12h10M10 17h4" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  shield: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z" />,
  logout: <path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 8l-4 4 4 4M6 12h10" />,

  // New for the redesign
  back: <path d="M19 12H5m6 6-6-6 6-6" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  chevronLeft: <path d="m15 6-6 6 6 6" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16ZM13.5 6.5l4 4" />,
  alert: <path d="M12 4 2.5 20h19ZM12 10v5M12 17.5v.01" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  flag: <path d="M5 21V4h12l-2 4 2 4H5" />,
  ban: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m5.6 5.6 12.8 12.8" />
    </>
  ),
  refresh: <path d="M20 11a8 8 0 0 0-14.3-4.4L4 8m0-4v4h4M4 13a8 8 0 0 0 14.3 4.4L20 16m0 4v-4h-4" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
  keyboard: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
    </>
  ),
  sparkle: <path d="M11 4 9 9l-5 2 5 2 2 5 2-5 5-2-5-2ZM19 15l-1 2-2 1 2 1 1 2 1-2 2-1-2-1Z" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  gift: (
    <>
      <path d="M4 11h16v10H4ZM3 7h18v4H3ZM12 7v14" />
      <path d="M12 7S10.5 3 8 3a2 2 0 0 0 0 4ZM12 7s1.5-4 4-4a2 2 0 0 1 0 4Z" />
    </>
  ),
  send: <path d="M12 19V5m-6 6 6-6 6 6" />,
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  home: <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4Z" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export const iconNames = Object.keys(paths) as IconName[];

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  /** sm 16 px, md 20 px (default), lg 24 px. */
  size?: "sm" | "md" | "lg";
  /** Accessible name. Leave empty for decorative icons next to text: they are hidden from assistive technology. */
  label?: string;
}

export function Icon({ name, size = "md", label, className, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cx(styles.icon, styles[size], className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      {paths[name] ?? paths.box}
    </svg>
  );
}
