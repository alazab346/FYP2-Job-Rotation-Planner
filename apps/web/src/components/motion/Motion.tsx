// Small, reusable GSAP building blocks. All of them render their final state
// immediately for reduced-motion users (animations only run under MOTION_OK).
import { useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { gsap, MOTION_OK, motion, useGSAP } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Fades/slides a page in when it mounts. */
export function PageFade({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from(ref.current, { autoAlpha: 0, y: 8, duration: motion.fast, ease: motion.ease, clearProps: "all" });
      });
    },
    { scope: ref },
  );
  return <div ref={ref}>{children}</div>;
}

/**
 * Staggers its direct children in. With `onScroll`, waits until the block
 * scrolls into view (once).
 */
export function Reveal({
  as: Tag = "div",
  className,
  onScroll = false,
  children,
  ...rest
}: {
  as?: "div" | "section";
  className?: string;
  onScroll?: boolean;
  children: ReactNode;
  "aria-label"?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from(el.children, {
          autoAlpha: 0,
          y: 14,
          duration: motion.base,
          ease: motion.ease,
          stagger: motion.stagger,
          clearProps: "transform,opacity,visibility",
          scrollTrigger: onScroll ? { trigger: el, start: "top 88%", once: true } : undefined,
        });
      });
    },
    { scope: ref },
  );
  return (
    <Tag ref={ref} className={className} {...rest}>
      {children}
    </Tag>
  );
}

/** Counts a number up from 0. Keeps decimals and leading zeros of the target. */
export function CountUp({ value, decimals = 0, pad = 0, className }: { value: number; decimals?: number; pad?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const format = (n: number) => {
    const text = n.toFixed(decimals);
    return pad ? text.padStart(pad, "0") : text;
  };
  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      el.textContent = format(value);
      gsap.matchMedia().add(MOTION_OK, () => {
        const counter = { n: 0 };
        el.textContent = format(0);
        gsap.to(counter, {
          n: value,
          duration: 0.9,
          ease: motion.ease,
          onUpdate: () => {
            el.textContent = format(counter.n);
          },
        });
      });
    },
    { dependencies: [value], scope: ref },
  );
  // The visible digits are driven by the animation; screen readers get the final value.
  return (
    <span className={cn("tabular-nums", className)}>
      <span ref={ref} aria-hidden="true" />
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

/** Renders "48", "08", "1.97"… as a CountUp; anything non-numeric as plain text. */
export function AnimatedValue({ text }: { text: string }) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return <>{text}</>;
  const decimals = match[2]?.length ?? 0;
  const pad = match[1].startsWith("0") && match[1].length > 1 ? match[1].length : 0;
  return <CountUp value={Number(text)} decimals={decimals} pad={pad} />;
}

/** A progress bar whose fill grows from the left when scrolled into view. */
export function GrowBar({
  ratio,
  fillClassName,
  fillStyle,
  className,
  ...rest
}: {
  ratio: number;
  fillClassName?: string;
  fillStyle?: CSSProperties;
  className?: string;
} & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from("[data-fill]", {
          scaleX: 0,
          transformOrigin: "left center",
          duration: 0.8,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: { trigger: ref.current, start: "top 95%", once: true },
        });
      });
    },
    { scope: ref },
  );
  return (
    <div ref={ref} className={cn("overflow-hidden rounded-full bg-muted", className)} {...rest}>
      <div data-fill className={cn("h-full rounded-full", fillClassName)} style={{ ...fillStyle, width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }} />
    </div>
  );
}
