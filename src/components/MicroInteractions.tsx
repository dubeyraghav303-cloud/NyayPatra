import React, { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import type { NavSection } from '../types/models';

/**
 * Micro-interaction #6: Crisp numeric count-up transition on mount/value change.
 */
export const CountUpNumber: React.FC<{ value: number; className?: string }> = ({
  value,
  className = '',
}) => {
  const [display, setDisplay] = useState(0);
  const prevRef = useRef(0);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (start === end || prefersReduced) {
      setDisplay(end);
      prevRef.current = end;
      return;
    }

    const duration = 360;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(start + (end - start) * eased);
      setDisplay(next);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        prevRef.current = end;
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value]);

  return <span className={`tabular-nums-strict ${className}`}>{display}</span>;
};

/**
 * Micro-interaction #2: Skeleton shimmer rows for chamber boot and tab/list loading.
 */
export const ChamberShimmer: React.FC<{ rows?: number }> = ({ rows = 5 }) => {
  return (
    <div aria-busy="true" aria-label="Loading case records" className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid grid-cols-12 items-center gap-4 py-3.5 px-2">
          <div className="col-span-2 h-3.5 rounded-[3px] vd-shimmer" />
          <div className="col-span-5 space-y-2">
            <div className="h-3.5 w-3/4 rounded-[3px] vd-shimmer" />
            <div className="h-2.5 w-1/2 rounded-[3px] vd-shimmer" />
          </div>
          <div className="col-span-2 h-3.5 rounded-[3px] vd-shimmer" />
          <div className="col-span-3 flex justify-end gap-2">
            <div className="h-6 w-20 rounded-[3px] vd-shimmer" />
            <div className="h-6 w-20 rounded-[3px] vd-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Micro-interaction #7: Upward translateY(12px) -> translateY(0) rise on scroll
 * over 360ms, keeping opacity strictly 1 (zero scroll fade-in).
 */
export const ScrollRiseSection: React.FC<{
  children: React.ReactNode;
  className?: string;
  id?: string;
}> = ({ children, className = '', id }) => {
  const ref = useRef<HTMLElement>(null);
  const [risen, setRisen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setRisen(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRisen(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.04, rootMargin: '0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id={id}
      ref={ref}
      data-risen={risen ? 'true' : 'false'}
      className={`vd-rise-section ${className}`}
    >
      {children}
    </section>
  );
};

/**
 * Micro-interaction #3: Miniature document token that glides to a target nav item.
 */
export interface FlyingTokenState {
  id: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  label: string;
}

export const FlyTokenOverlay: React.FC<{ token: FlyingTokenState | null }> = ({ token }) => {
  const [launched, setLaunched] = useState(false);

  useEffect(() => {
    if (!token) {
      setLaunched(false);
      return;
    }
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setLaunched(true));
    });
    return () => cancelAnimationFrame(id);
  }, [token]);

  if (!token) return null;

  return (
    <div
      aria-hidden="true"
      className="no-print vd-fly-token flex items-center gap-1.5 rounded border border-[#222220] bg-[#222220] px-2.5 py-1 text-[11px] font-medium text-white shadow-md"
      style={{
        left: `${token.startX}px`,
        top: `${token.startY}px`,
        transform: launched
          ? `translate(${token.dx}px, ${token.dy}px) scale(0.75)`
          : 'translate(0px, 0px) scale(1)',
        opacity: launched ? 0.15 : 1,
      }}
    >
      <FileText className="h-3.5 w-3.5" />
      <span>{token.label}</span>
    </div>
  );
};

export function computeFlyVector(
  sourceEl: HTMLElement | null,
  targetNav: NavSection,
  label: string,
): FlyingTokenState | null {
  if (typeof document === 'undefined') return null;
  const targetEl = document.querySelector<HTMLElement>(`[data-nav-target="${targetNav}"]`);
  if (!targetEl) return null;

  const targetRect = targetEl.getBoundingClientRect();
  const sourceRect = sourceEl
    ? sourceEl.getBoundingClientRect()
    : { left: window.innerWidth * 0.5, top: window.innerHeight * 0.5, width: 0, height: 0 };

  const startX = sourceRect.left + sourceRect.width * 0.25;
  const startY = sourceRect.top;
  const endX = targetRect.left + targetRect.width * 0.5;
  const endY = targetRect.top + targetRect.height * 0.3;

  return {
    id: Date.now(),
    startX,
    startY,
    dx: endX - startX,
    dy: endY - startY,
    label,
  };
}
