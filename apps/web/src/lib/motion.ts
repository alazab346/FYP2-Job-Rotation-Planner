// Motion setup (GSAP + Lenis). Every animation runs inside
// gsap.matchMedia(MOTION_OK), so users who ask their system for reduced motion
// get no animation at all (WCAG 2.3.3).
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/** Media query under which animations are allowed. */
export const MOTION_OK = "(prefers-reduced-motion: no-preference)";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Shared easing/durations so all motion feels like one system. */
export const motion = {
  ease: "power2.out",
  fast: 0.35,
  base: 0.5,
  stagger: 0.06,
} as const;

export { gsap, ScrollTrigger, useGSAP };
