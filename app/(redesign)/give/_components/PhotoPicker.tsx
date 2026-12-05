"use client";

import { useCallback, useId, useRef, useState, type DragEvent } from "react";

import { Badge } from "@/components/ayllo/Badge";
import { Button, IconButton } from "@/components/ayllo/Button";
import { Icon } from "@/components/ayllo/Icon";
import { Photo } from "@/components/ayllo/Photo";
import { cx } from "@/components/ayllo/cx";
import { limits } from "@/lib/client/categories";

import styles from "./PhotoPicker.module.css";
import { PhotoError, prepareImage, TOO_LARGE } from "./photos";
import { CameraCapture } from "./CameraCapture";

export interface PhotoPickerProps {
  photos: string[];
  onChange: (photos: string[]) => void;
  /** Validation message from the form, e.g. "Add at least one photo". */
  error?: string | null;
  /** Id of the element the form focuses when the photo is missing. */
  focusId?: string;
}

/**
 * Step 1 of Give: up to 4 photos, the first is the cover.
 * "Take a photo" opens a real browser camera preview. "Choose a photo" opens the library.
 */
export function PhotoPicker({ photos, onChange, error, focusId }: PhotoPickerProps) {
  const library = useRef<HTMLInputElement>(null);
  const [cameraOpen,setCameraOpen]=useState(false);
  const closeCamera=useCallback(()=>setCameraOpen(false),[]);
  const busyRef=useRef(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const errorId = useId();
  const room = limits.photos - photos.length;
  const message = problem ?? error ?? null;

  async function add(files: FileList | File[] | null) {
    if(busyRef.current)return false;
    const list = Array.from(files ?? []);
    if (!list.length) return false;
    setProblem(null);
    if (list.length > room) setProblem(room > 0 ? "Only " + limits.photos + " photos fit. The first " + room + " were added." : "You already have " + limits.photos + " photos. Remove one to add another.");
    const picked = list.slice(0, Math.max(0, room));
    if (!picked.length) return false;
    busyRef.current=true;
    setBusy(true);
    const ready: string[] = [];
    for (const file of picked) {
      try {
        ready.push(await prepareImage(file));
      } catch (failure) {
        setProblem(failure instanceof PhotoError ? failure.message : TOO_LARGE);
      }
    }
    setBusy(false);
    busyRef.current=false;
    if (ready.length) onChange([...photos, ...ready].slice(0, limits.photos));
    return ready.length>0;
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    void add(event.dataTransfer.files);
  }

  function makeCover(index: number) {
    const next = [...photos];
    const [photo] = next.splice(index, 1);
    onChange([photo, ...next]);
  }

  function remove(index: number) {
    setProblem(null);
    onChange(photos.filter((_, position) => position !== index));
  }

  const inputs = (
    <>
      <input
        ref={library}
        type="file"
        accept="image/*"
        multiple
        className="ayllo-sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          void add(event.target.files);
          event.target.value = "";
        }}
      />
    </>
  );

  const buttons = (primary: boolean) => (
    <div className={styles.buttons}>
      <Button
        id={primary ? focusId : undefined}
        variant={primary ? "primary" : "secondary"}
        size={primary ? "md" : "sm"}
        iconStart="camera"
        loading={busy}
        aria-describedby={message ? errorId : undefined}
        onClick={() => setCameraOpen(true)}
      >
        Take a photo
      </Button>
      <Button variant={primary ? "secondary" : "quiet"} size={primary ? "md" : "sm"} iconStart="plus" disabled={busy} onClick={() => library.current?.click()}>
        Choose a photo
      </Button>
    </div>
  );

  return (
    <div className={styles.picker}>
      {inputs}
      {cameraOpen?<CameraCapture onClose={closeCamera} onChoose={()=>{closeCamera();library.current?.click();}} onUse={(file)=>add([file])}/>:null}
      {photos.length === 0 ? (
        <div
          className={cx(styles.drop, dragging && styles.dragging, message && styles.invalid)}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <span className={styles.dropIcon} aria-hidden="true">
            <Icon name="camera" size="lg" />
          </span>
          <p className={styles.dropTitle}>Add a photo</p>
          <p className={styles.dropHint}>A clear photo in daylight helps a neighbor say yes. For a textbook, show the cover with the edition.</p>
          {buttons(true)}
        </div>
      ) : (
        <>
          <ul className={styles.thumbs} aria-label="Your photos" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
            {photos.map((photo, index) => (
              <li key={index + photo.slice(-24)} className={styles.thumb}>
                <div className={styles.thumbPhoto}>
                  <Photo src={photo} alt={index === 0 ? "Cover photo" : "Photo " + (index + 1)} ratio="4/5" priority />
                  {index === 0 ? (
                    <span className={styles.cover}>
                      <Badge tone="primary">Cover</Badge>
                    </span>
                  ) : null}
                  <IconButton icon="close" label={"Remove photo " + (index + 1)} variant="secondary" size="sm" className={styles.remove} disabled={busy} onClick={() => remove(index)} />
                </div>
                {index > 0 ? (
                  <Button variant="quiet" size="sm" disabled={busy} onClick={() => makeCover(index)}>
                    Make cover
                  </Button>
                ) : (
                  <span className={styles.coverNote}>Shown first</span>
                )}
              </li>
            ))}
            {room > 0 ? (
              <li className={cx(styles.thumb, styles.addCell)}>
                <div className={cx(styles.addTile, busy && styles.busy)} aria-hidden="true" onClick={() => (busy ? undefined : library.current?.click())}>
                  <Icon name="plus" size="lg" />
                  <span>{busy ? "Preparing…" : room === 1 ? "1 more fits" : room + " more fit"}</span>
                </div>
              </li>
            ) : null}
          </ul>
          {room > 0 ? buttons(false) : <p className={styles.dropHint}>That’s the most photos an item can have.</p>}
        </>
      )}
      {message ? (
        <p id={errorId} className={styles.error} role="alert">
          <Icon name="alert" size="sm" />
          <span>{message}</span>
        </p>
      ) : null}
    </div>
  );
}
