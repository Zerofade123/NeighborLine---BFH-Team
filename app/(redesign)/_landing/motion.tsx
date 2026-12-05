"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

import styles from "./landing.module.css";

/**
 * Pauses the CSS loops of a scene while it is off screen, so a long page never animates what
 * nobody sees. It writes `data-offscreen` on the element directly: no re-render.
 */
export function usePauseOffscreen<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => node.toggleAttribute("data-offscreen", !entry.isIntersecting), { rootMargin: "64px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return ref;
}

/**
 * A call to action that leans a few pixels toward the pointer. Only with a precise pointer and
 * without reduced motion; on touch screens it is a plain wrapper.
 */
export function Magnetic({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    if (!fine.matches) return;
    const move = (event: PointerEvent) => {
      const box = node.getBoundingClientRect();
      const x = (event.clientX - box.left - box.width / 2) / box.width;
      const y = (event.clientY - box.top - box.height / 2) / box.height;
      node.style.setProperty("--pull-x", (x * 10).toFixed(1) + "px");
      node.style.setProperty("--pull-y", (y * 8).toFixed(1) + "px");
    };
    const leave = () => {
      node.style.setProperty("--pull-x", "0px");
      node.style.setProperty("--pull-y", "0px");
    };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerleave", leave);
    return () => {
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerleave", leave);
    };
  }, []);
  return (
    <span ref={ref} className={styles.magnetic}>
      {children}
    </span>
  );
}
