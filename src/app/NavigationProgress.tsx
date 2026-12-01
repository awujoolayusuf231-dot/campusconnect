import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { LoadingState } from "./LoadingState";

interface NavigationProgressContextValue {
  complete: () => void;
  start: () => void;
  beginSuspension: () => void;
  endSuspension: () => void;
}

const noOp = () => undefined;
const NavigationCompleteContext = createContext<NavigationProgressContextValue>({
  complete: noOp,
  start: noOp,
  beginSuspension: noOp,
  endSuspension: noOp,
});

export function NavigationProgressProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [completing, setCompleting] = useState(false);
  const visibleRef = useRef(false);
  const pendingRef = useRef(false);
  const suspensionCount = useRef(0);
  const currentLocationKey = useRef(location.key);
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const complete = useCallback(() => {
    if (!pendingRef.current || suspensionCount.current > 0) return;
    pendingRef.current = false;
    if (showTimer.current) clearTimeout(showTimer.current);
    if (watchdogTimer.current) clearTimeout(watchdogTimer.current);
    if (!visibleRef.current) return;

    setCompleting(true);
    finishTimer.current = setTimeout(() => {
      visibleRef.current = false;
      setVisible(false);
      setCompleting(false);
    }, 180);
  }, []);

  const start = useCallback(() => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setCompleting(false);
    showTimer.current = setTimeout(() => {
      visibleRef.current = true;
      setVisible(true);
    }, 100);
    watchdogTimer.current = setTimeout(complete, 15_000);
  }, [complete]);

  const beginSuspension = useCallback(() => {
    suspensionCount.current += 1;
  }, []);

  const endSuspension = useCallback(() => {
    suspensionCount.current = Math.max(0, suspensionCount.current - 1);
    if (suspensionCount.current === 0) complete();
  }, [complete]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;

      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin) return;
      if (destination.pathname === location.pathname
        && destination.search === location.search) return;
      start();
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [location.pathname, location.search, start]);

  useEffect(() => {
    if (currentLocationKey.current === location.key) return;
    currentLocationKey.current = location.key;
    start();
  }, [location.key, start]);

  useEffect(() => () => {
    if (showTimer.current) clearTimeout(showTimer.current);
    if (finishTimer.current) clearTimeout(finishTimer.current);
    if (watchdogTimer.current) clearTimeout(watchdogTimer.current);
  }, []);

  return (
    <NavigationCompleteContext.Provider value={{ complete, start, beginSuspension, endSuspension }}>
      {visible && (
        <div
          role="status"
          aria-label="Loading page"
          className={`fixed inset-x-0 top-0 z-[100] h-1 overflow-hidden bg-primary-soft transition-opacity duration-150 ${completing ? "opacity-0" : "opacity-100"}`}
        >
          <span className="cc-navigation-progress absolute inset-y-0 left-0 w-1/3 bg-primary" />
          <span className="sr-only">Loading requested page</span>
        </div>
      )}
      {children}
    </NavigationCompleteContext.Provider>
  );
}

export function RouteLoaded({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const location = useLocation();
  const { complete } = useContext(NavigationCompleteContext);

  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(complete, 0);
    return () => clearTimeout(timer);
  }, [complete, enabled, location.key]);

  return children;
}

export function RouteLoadingFallback({ label, variant = "page" }: { label: string; variant?: "page" | "panel" | "feed" | "profile" | "rows" | "grid" | "comments" }) {
  const { beginSuspension, endSuspension } = useContext(NavigationCompleteContext);

  useEffect(() => {
    beginSuspension();
    return endSuspension;
  }, [beginSuspension, endSuspension]);

  return <LoadingState label={label} variant={variant} />;
}
