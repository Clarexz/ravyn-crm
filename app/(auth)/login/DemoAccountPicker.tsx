"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Building2, Home, Stethoscope, Briefcase, UtensilsCrossed, ShieldCheck, Users } from "lucide-react";
import { DEMO_ACCOUNTS, DEMO_USERS, type DemoAccountId } from "@/lib/demo/config";

const ICONS: Record<string, React.ElementType> = {
  health: Stethoscope,
  restaurant: UtensilsCrossed,
  real_estate: Home,
  professional_services: Briefcase,
};

// Selector de cuenta demo: cada tarjeta entra a un negocio de otro giro (clientes, servicios y secciones propios).
export function DemoAccountPicker() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Paso 1: negocio. Paso 2: usuario con el que se entra (solo demo, para cambiar de usuario rapido).
  const [account, setAccount] = useState<DemoAccountId | null>(null);

  const choose = async (account: string, user: string) => {
    setBusy(user);
    setError(null);
    try {
      const res = await fetch("/api/demo/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, user }),
      });
      if (!res.ok) throw new Error("http");
      // Recarga completa: menu, etiquetas y datos cambian con el giro.
      window.location.assign("/dashboard");
    } catch {
      setError("No se pudo abrir la cuenta demo. Intenta de nuevo.");
      setBusy(null);
    }
  };

  const selected = DEMO_ACCOUNTS.find((a) => a.id === account);

  return (
    <main className="min-h-[100dvh] bg-[#0A1628] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-3xl space-y-8">
        <div className="text-center space-y-2">
          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-accent)]" aria-hidden>
            <span className="text-sm font-black text-white">R</span>
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white">Ravyn CRM</h1>
          <p className="text-sm text-slate-300">
            {selected ? `${selected.business}: elige con qué usuario entrar.` : "Elige una cuenta demo para explorar el CRM de cada giro."}
          </p>
        </div>

        {selected && account ? (
          <section aria-label={`Usuarios de ${selected.business}`} className="space-y-4">
            <button
              type="button"
              data-testid="demo-back"
              onClick={() => setAccount(null)}
              disabled={busy !== null}
              className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden /> Cambiar de negocio
            </button>
            <ul className="grid gap-4 sm:grid-cols-3">
              {DEMO_USERS[account].map((u) => {
                const initials = u.name.split(" ").filter((w) => !w.endsWith(".")).slice(0, 2).map((w) => w[0]).join("");
                const admin = u.role === "admin";
                return (
                  <li key={u.id}>
                    <button
                      type="button"
                      data-testid={`demo-user-${u.id}`}
                      disabled={busy !== null}
                      onClick={() => void choose(account, u.id)}
                      className="group flex min-h-[44px] w-full cursor-pointer flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-5 text-left transition-colors hover:border-white/30 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-wait disabled:opacity-60"
                    >
                      <span className="flex items-center gap-3">
                        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-base font-black text-sky-200">{initials}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-base font-bold text-white">{u.name}</span>
                          <span className="block truncate text-xs text-slate-300">{u.title}</span>
                        </span>
                      </span>
                      <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${admin ? "bg-emerald-500/20 text-emerald-200" : "bg-slate-500/25 text-slate-200"}`}>
                        {admin ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> : <Users className="h-3.5 w-3.5" aria-hidden />}
                        {admin ? "Administrador" : "Equipo"}
                      </span>
                      <span className="text-sm leading-relaxed text-slate-300">
                        {admin ? "Aprueba acciones críticas de los agentes." : "Las acciones críticas requieren administrador."}
                      </span>
                      <span className="mt-auto flex items-center gap-1 text-xs font-semibold text-white">
                        {busy === u.id ? "Abriendo..." : "Entrar"}
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : (
        <ul className="grid gap-4 sm:grid-cols-2" aria-label="Cuentas demo">
          {DEMO_ACCOUNTS.map((a) => {
            const Icon = ICONS[a.id] ?? Building2;
                        return (
              <li key={a.id}>
                <button
                  type="button"
                  data-testid={`demo-account-${a.id}`}
                  onClick={() => setAccount(a.id)}
                  className="group flex min-h-[44px] w-full cursor-pointer flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-5 text-left transition-colors hover:border-white/30 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-wait disabled:opacity-60"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-base font-bold text-white">{a.business}</span>
                      <span className="block text-xs font-semibold uppercase tracking-wider text-sky-300">{a.sector}</span>
                    </span>
                  </div>
                  <span className="text-sm leading-relaxed text-slate-300">{a.description}</span>
                  <span className="mt-auto flex items-center justify-between text-xs text-slate-400">
                    <span>Usuarios: {DEMO_USERS[a.id].length}</span>
                    <span className="flex items-center gap-1 font-semibold text-white">
                      Elegir
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        )}
        {error && (
          <p role="alert" className="text-center text-sm text-red-300">
            {error}
          </p>
        )}
        <p className="text-center text-xs text-slate-400">Modo demo: los datos son de ejemplo y se reinician al reiniciar el servidor.</p>
      </div>
    </main>
  );
}
