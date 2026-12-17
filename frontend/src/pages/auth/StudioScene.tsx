import { useEffect, useRef, type ReactNode } from 'react';

export function StudioScene({ className, children }: { className: string; children: ReactNode }) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      import('./studio-renderer').then(({ mountStudio }) => {
        if (!cancelled) stop = mountStudio(element);
      }).catch(() => {
        // Keep the CSS assembly when the device cannot open a WebGL context.
      });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelled = true;
      stop?.();
    };
  }, []);

  return <div className={className} ref={container} aria-hidden="true">{children}</div>;
}
