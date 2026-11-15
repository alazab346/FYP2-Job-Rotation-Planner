import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import Lenis from "lenis";
import { gsap, prefersReducedMotion, ScrollTrigger } from "@/lib/motion";

/** Areas that keep native scrolling: dialogs, menus, select lists, popovers, anything marked data-lenis-prevent. */
const NATIVE_SCROLL = '[data-lenis-prevent], [role="dialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper]';

/** True while a Radix dialog, dropdown menu or select has locked page scrolling. */
const scrollLocked = () => document.body.hasAttribute("data-scroll-locked");

/**
 * Lenis smooth scrolling for the main app pages (not the printable report).
 * - driven by GSAP's ticker so ScrollTrigger animations stay in sync
 * - steps aside while a Radix dialog/menu/select locks page scroll (native
 *   scrolling + Radix's own lock take over; we never call lenis.stop(), whose
 *   `overflow: clip` on <html> reset the scroll position and closed menus
 *   opened lower down the page)
 * - off entirely for prefers-reduced-motion users
 * - jumps to the top on every page change
 */
export function SmoothScroll() {
  const location = useLocation();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;

    const lenis = new Lenis({
      autoRaf: false,
      lerp: 0.14, // light smoothing: still feels direct in a data-heavy tool
      wheelMultiplier: 1,
      prevent: (node) => scrollLocked() || !!node.closest?.(NATIVE_SCROLL),
    });
    lenisRef.current = lenis;

    const offScroll = lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Radix (dialogs, dropdowns, selects) sets data-scroll-locked on <body> while open.
    // Lenis then ignores input (see `prevent`); here we only cancel any smooth
    // scroll still in flight so the page stays exactly where it is.
    const syncLock = () => {
      if (scrollLocked()) lenis.scrollTo(window.scrollY, { immediate: true, force: true });
    };
    const observer = new MutationObserver(syncLock);
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-scroll-locked"] });

    return () => {
      observer.disconnect();
      offScroll();
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // New page: start at the top (with or without Lenis).
  useEffect(() => {
    if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
  }, [location.pathname]);

  return null;
}
