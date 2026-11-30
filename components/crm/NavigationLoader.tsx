"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { PageLoading } from "@/components/crm/PageLoading";

const MIN_VISIBLE_MS = 2000;
const GIVE_UP_MS = 20000;

// Cubre el area de contenido (no la barra lateral) desde el instante del clic en un enlace interno,
// sin esperar al servidor, y se mantiene al menos MIN_VISIBLE_MS aunque la pagina ya haya cargado.
export function NavigationLoader({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [from, setFrom] = useState<string | null>(null);
  const startedAt = useRef(0);
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // Sin filtrar defaultPrevented: next/link lo marca al navegar en cliente.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === pathRef.current) return;
      startedAt.current = Date.now();
      setFrom(pathRef.current);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (from === null) return;
    const arrived = pathname !== from;
    const wait = arrived ? Math.max(0, MIN_VISIBLE_MS - (Date.now() - startedAt.current)) : GIVE_UP_MS;
    const t = setTimeout(() => setFrom(null), wait);
    return () => clearTimeout(t);
  }, [from, pathname]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {children}
      {from !== null && (
        <div data-testid="nav-loading" className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--bg-surface)]">
          <PageLoading />
        </div>
      )}
    </div>
  );
}
