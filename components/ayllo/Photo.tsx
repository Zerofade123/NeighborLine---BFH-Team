"use client";

import { useState } from "react";

import { Icon, type IconName } from "./Icon";
import styles from "./Photo.module.css";
import { cx } from "./cx";

export interface PhotoProps {
  /** Image URL, or a data URL for a photo that is not uploaded yet. Empty shows the fallback tile. */
  src?: string | null;
  /** Describe the item ("Grey reading chair"). Pass "" when the title is right next to the photo. */
  alt: string;
  /** Aspect ratio of the frame. Item photos are 4:5 everywhere. */
  ratio?: "4/5" | "1/1" | "4/3" | "16/9";
  /** Load now instead of lazily: only for the first photo above the fold. */
  priority?: boolean;
  /** Icon of the fallback tile, usually the category icon. */
  fallbackIcon?: IconName;
  /** `sizes` attribute, when the page knows the rendered width. */
  sizes?: string;
  className?: string;
}

/**
 * A photo in a fixed-ratio frame: no layout shift, lazy by default, cropped to fill,
 * with a quiet icon tile when there is no photo or it fails to load.
 */
export function Photo({ src, alt, ratio = "4/5", priority = false, fallbackIcon = "box", sizes, className }: PhotoProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const show = !!src && failedSrc !== src;
  return (
    <span className={cx(styles.frame, styles["r" + ratio.replace("/", "x")], className)}>
      {show ? (
        // Item photos come from /api/photos or from the device as data URLs: next/image adds nothing here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={styles.image}
          src={src}
          alt={alt}
          sizes={sizes}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          decoding="async"
          draggable={false}
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span className={styles.fallback} role={alt ? "img" : undefined} aria-label={alt || undefined}>
          <Icon name={fallbackIcon} size="lg" />
        </span>
      )}
    </span>
  );
}
