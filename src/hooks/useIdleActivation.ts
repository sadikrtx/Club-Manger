import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Defers activating secondary Firestore subscriptions until either:
 * 1) the user visits one of the matching `immediatePrefixes` (or `forceImmediate` is true), OR
 * 2) initial first-paint + idle window (`delayMs`) completes cleanly.
 *
 * Prevents 30+ simultaneous Firestore listeners from contending with `/home` initial paint
 * while preserving full search / notification / More-page data once idle or navigated.
 */
export function useIdleActivation(
  enabled: boolean,
  immediatePrefixes: readonly string[],
  forceImmediate = false,
  delayMs = 800,
): boolean {
  const { pathname } = useLocation();
  const isRouteImmediate =
    forceImmediate ||
    immediatePrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );

  const [idleReached, setIdleReached] = useState(false);

  useEffect(() => {
    if (!enabled || isRouteImmediate || idleReached) return;
    let cancelled = false;
    let idleHandle: number | null = null;
    let timerHandle: number | null = null;

    const activate = () => {
      if (!cancelled) setIdleReached(true);
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    timerHandle = window.setTimeout(() => {
      if (typeof w.requestIdleCallback === 'function') {
        idleHandle = w.requestIdleCallback(activate, { timeout: 600 });
      } else {
        activate();
      }
    }, delayMs);

    return () => {
      cancelled = true;
      if (timerHandle !== null) window.clearTimeout(timerHandle);
      if (idleHandle !== null && typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(idleHandle);
      }
    };
  }, [enabled, isRouteImmediate, idleReached, delayMs]);

  return enabled && (isRouteImmediate || idleReached);
}
