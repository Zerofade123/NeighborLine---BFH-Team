"use client";

import { useState, type KeyboardEvent } from "react";

import { IconButton } from "./Button";
import type { IconName } from "./Icon";
import { Photo } from "./Photo";
import styles from "./PhotoGallery.module.css";
import { cx } from "./cx";

export interface PhotoGalleryProps {
  /** Up to four photo URLs. The first one is the cover. */
  photos: readonly string[];
  /** The item title: photos are announced as "<title>, photo 2 of 3". */
  title: string;
  /** Icon of the tile shown when there is no photo (requests). */
  fallbackIcon?: IconName;
  /** Aspect ratio of the main photo. */
  ratio?: "4/5" | "1/1" | "4/3";
  /** Content laid over the top-left corner of the main photo, e.g. an "Example" badge. */
  overlay?: React.ReactNode;
  className?: string;
}

/**
 * The large photo of an item with its thumbnails. Arrow keys and the side buttons move between photos.
 * The main photo loads eagerly (it is the page's main content); thumbnails load lazily.
 */
export function PhotoGallery({ photos, title, fallbackIcon = "box", ratio = "4/5", overlay, className }: PhotoGalleryProps) {
  const [selected, setSelected] = useState(0);
  const count = photos.length;
  const index = Math.min(selected, Math.max(0, count - 1));
  const go = (delta: number) => setSelected((index + delta + count) % count);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (count < 2) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    }
  }

  return (
    <div className={cx(styles.gallery, className)} role="group" aria-roledescription="photo gallery" aria-label={"Photos of " + title} onKeyDown={onKeyDown}>
      <div className={styles.stage}>
        <Photo src={photos[index]} alt={count ? title + (count > 1 ? ", photo " + (index + 1) + " of " + count : "") : "No photo for " + title} ratio={ratio} priority fallbackIcon={fallbackIcon} />
        {overlay ? <div className={styles.overlay}>{overlay}</div> : null}
        {count > 1 ? (
          <>
            <IconButton icon="chevronLeft" label="Previous photo" variant="secondary" size="sm" className={cx(styles.arrow, styles.previous)} onClick={() => go(-1)} />
            <IconButton icon="chevronRight" label="Next photo" variant="secondary" size="sm" className={cx(styles.arrow, styles.next)} onClick={() => go(1)} />
            <span className={styles.counter} aria-hidden="true">
              {index + 1} / {count}
            </span>
          </>
        ) : null}
      </div>
      {count > 1 ? (
        <ul className={styles.thumbs}>
          {photos.map((photo, position) => (
            <li key={photo + position}>
              <button
                type="button"
                className={cx(styles.thumb, position === index && styles.current)}
                aria-label={"Show photo " + (position + 1) + " of " + count}
                aria-current={position === index ? "true" : undefined}
                onClick={() => setSelected(position)}
              >
                <Photo src={photo} alt="" ratio="1/1" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
