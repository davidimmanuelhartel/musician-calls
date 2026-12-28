'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, type ReactNode, type MouseEvent } from 'react';

const tabs = ['substitutes', 'requests', 'members', 'settings'] as const;
type Tab = (typeof tabs)[number];

export function EnsembleTabs({
  base,
  name,
  labels,
  panels,
}: {
  base: string;
  name: string;
  labels: Record<Tab, string>;
  panels: Record<Tab, ReactNode>;
}) {
  const view = useSearchParams().get('view');
  const tab = tabs.find((key) => key === view) ?? 'substitutes';
  const router = useRouter();
  const lastCheck = useRef(0);

  // Show the current snapshot immediately. Recheck for other members' changes on
  // navigation or returning to the app, without polling an idle browser.
  useEffect(() => {
    function refreshIfStale() {
      const now = performance.now();
      if (lastCheck.current && now - lastCheck.current < 15000) return;
      if (lastCheck.current) router.refresh();
      lastCheck.current = now;
    }
    refreshIfStale();
    window.addEventListener('focus', refreshIfStale);
    return () => window.removeEventListener('focus', refreshIfStale);
  }, [router, tab]);

  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    const href = event.currentTarget.href;
    if (window.location.href !== href) window.history.pushState(null, '', href);
  }
  return (
    <>
      <nav className="ensemble-nav" aria-label={name}>
        {tabs.map((key) => (
          <a
            key={key}
            href={key === 'substitutes' ? base : base + '?view=' + key}
            onClick={navigate}
            aria-current={tab === key ? 'page' : undefined}
          >
            {labels[key]}
          </a>
        ))}
      </nav>
      <div key={tab}>{panels[tab]}</div>
    </>
  );
}
