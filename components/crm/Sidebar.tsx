"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Calendar,
  Users,
  Settings,
  Menu,
  X,
  LogOut,
  BarChart3,
  Tag,
  Receipt,
  Bot,
  KanbanSquare,
  ArrowLeftRight,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { useTenant } from "@/components/crm/TenantProvider";
import { buildNav } from "@/lib/industry/nav";
import { isDemoMode, type DemoUser } from "@/lib/demo/config";

const ICONS: Record<string, React.ElementType> = {
  dashboard: LayoutDashboard,
  bot: Bot,
  settings: Settings,
  users: Users,
  calendar: Calendar,
  tag: Tag,
  receipt: Receipt,
  chart: BarChart3,
  kanban: KanbanSquare,
};

interface SidebarProps {
  clinicName?: string;
  userName?: string;
  userEmail?: string;
}

export function Sidebar({
  clinicName = "Clínica Demo",
  userName = "Usuario Admin",
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const tenant = useTenant();
  const navItems = buildNav(tenant.modules);
  // Demo: usuario actual y los de su negocio, para cambiar de usuario con un clic.
  const [demo, setDemo] = useState<{ account: string; user: DemoUser; users: DemoUser[] } | null>(null);
  const [switching, setSwitching] = useState<string | null>(null);

  useEffect(() => {
    if (!isDemoMode()) return;
    let alive = true;
    fetch("/api/demo/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d?.account && setDemo(d))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const switchUser = async (u: DemoUser) => {
    if (!demo || u.id === demo.user.id || switching) return;
    setSwitching(u.id);
    try {
      const res = await fetch("/api/demo/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: demo.account, user: u.id }),
      });
      if (!res.ok) throw new Error("http");
      // Recarga completa en la misma pagina: el rol cambia lo que se puede aprobar.
      window.location.reload();
    } catch {
      setSwitching(null);
    }
  };

  const handleLogout = async () => {
    if (isDemoMode()) {
      // Demo: olvidar la cuenta elegida (cookie httpOnly) y volver al selector.
      await fetch("/api/demo/session", { method: "DELETE" }).catch(() => undefined);
    } else {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    setMobileOpen(false);
    router.push("/login");
    router.refresh();
  };

  const switchAccount = () => {
    setMobileOpen(false);
    router.push("/login?switch=1");
  };

  const NavContent = () => (
    <div className="flex flex-col h-full bg-[var(--sidebar-bg)] transition-colors">
      {/* Clinic name */}
      <div className="px-6 py-12">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-[var(--accent)] rounded-xl flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/20 rotate-3">
            <span className="text-white font-black text-sm -rotate-3">R</span>
          </div>
          <span className="font-black text-white text-lg tracking-tight truncate">
            {clinicName}
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav data-testid="sidebar-nav" className="flex-1 px-4 space-y-2 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = ICONS[item.icon] ?? Tag;
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-4 px-4 py-3.5 rounded-2xl text-sm font-bold transition-all duration-300",
                isActive
                  ? "bg-[var(--sidebar-item-active-bg)] text-[var(--sidebar-text-active)] shadow-xl translate-x-2"
                  : "text-[var(--sidebar-text)] hover:text-white hover:bg-white/5"
              )}
            >
              <Icon className={cn("w-5 h-5 shrink-0 transition-colors", isActive ? "text-[var(--accent)]" : "text-[var(--sidebar-text)]")} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Usuario y sesion: separado de la navegacion; la accion destructiva va aparte */}
      <div className="px-4 py-6 mt-auto border-t border-white/10">
        <div className="flex items-center gap-3 px-2 mb-4">
          <Avatar className="w-10 h-10 shrink-0 border-2 border-white/10 ring-2 ring-emerald-500/20">
            <AvatarFallback className="bg-white/10 text-white font-black text-xs">
              {(demo?.user.name ?? userName).charAt(0)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-black text-white truncate leading-none">
              {demo?.user.name ?? userName}
            </span>
            <span className="text-[10px] text-white/60 truncate font-bold uppercase tracking-widest mt-1">
              {demo ? demo.user.title : isDemoMode() ? "Cuenta demo" : "Premium Staff"}
            </span>
          </div>
        </div>
        {demo && (
          <div role="group" aria-label="Cambiar de usuario" data-testid="user-switcher" className="mb-3">
            <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-white/50">Cambiar de usuario</p>
            {demo.users.map((u) => {
              const current = u.id === demo.user.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  data-testid={`switch-user-${u.id}`}
                  aria-current={current ? "true" : undefined}
                  disabled={current || switching !== null}
                  onClick={() => void switchUser(u)}
                  className={cn(
                    "flex min-h-[44px] w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400",
                    current ? "bg-white/10 text-white" : "text-white/75 hover:bg-white/10 hover:text-white disabled:opacity-60",
                  )}
                >
                  {u.role === "admin" ? <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden /> : <Users className="h-4 w-4 shrink-0" aria-hidden />}
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{u.name}</span>
                    <span className="block truncate text-[10px] text-white/55">{u.role === "admin" ? "Administrador" : "Equipo"} · {u.title}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {isDemoMode() && (
          <Button
            variant="ghost"
            size="sm"
            data-testid="switch-account"
            className="w-full justify-start text-white/80 hover:text-white hover:bg-white/10 text-xs font-bold h-11 rounded-xl cursor-pointer"
            onClick={switchAccount}
          >
            <ArrowLeftRight className="w-4 h-4 mr-2" aria-hidden />
            Cambiar de negocio
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          data-testid="logout"
          className="mt-2 w-full justify-start text-red-300 hover:text-red-200 hover:bg-red-500/15 text-xs font-bold h-11 rounded-xl cursor-pointer"
          onClick={handleLogout}
        >
          <LogOut className="w-4 h-4 mr-2" aria-hidden />
          Cerrar sesión
        </Button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile hamburger button */}
      <Button
        variant="ghost"
        size="icon"
        className="fixed top-[12px] left-4 z-50 md:hidden text-white hover:bg-white/10"
        onClick={() => setMobileOpen(!mobileOpen)}
        aria-label="Toggle sidebar"
      >
        {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </Button>

      {/* Mobile sidebar */}
      <aside
        className={cn(
          "fixed top-0 left-0 h-full w-72 bg-[var(--sidebar-bg)] z-50 transition-transform duration-300 ease-in-out md:hidden shadow-2xl",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <NavContent />
      </aside>

      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-72 shrink-0 h-full bg-[var(--sidebar-bg)] flex-col relative z-20">
        <NavContent />
      </aside>
    </>
  );
}
