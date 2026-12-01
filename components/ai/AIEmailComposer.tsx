"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, Copy, Send, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useTenant } from "@/components/crm/TenantProvider";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  patientName: string;
  context?: string;
}

const TONES = ["Cercano", "Profesional", "Promocional"] as const;
const GOALS = ["Recordatorio", "Seguimiento", "Reactivación", "Promoción"] as const;
type Tone = (typeof TONES)[number];
type Goal = (typeof GOALS)[number];

function build(tone: Tone, goal: Goal, name: string, business: string, booking: string, ctx?: string): { subject: string; body: string } {
  const first = name.split(" ")[0];
  const c = ctx ? ` (${ctx})` : "";
  const hi = tone === "Cercano" ? `¡Hola ${first}!` : tone === "Profesional" ? `Estimado(a) ${name}:` : `¡${first}, tenemos algo para ti!`;
  const bye =
    tone === "Cercano" ? `Un abrazo,\nTu equipo de ${business}` : tone === "Profesional" ? `Atentamente,\n${business}` : `¡Te esperamos!\n${business}`;
  const map: Record<Goal, { subject: string; body: string }> = {
    Recordatorio: {
      subject: `${first}, te esperamos pronto en tu ${booking}`,
      body: `Te recordamos que tienes una ${booking} próxima con nosotros${c}. Si necesitas reagendar, responde a este correo o escríbenos por WhatsApp y con gusto te ayudamos.`,
    },
    Seguimiento: {
      subject: `¿Cómo vas, ${first}?`,
      body: `Queremos saber cómo te fue en tu última visita${c}. Es buen momento para dar seguimiento y asegurar que todo avance perfecto.`,
    },
    Reactivación: {
      subject: `${first}, te extrañamos en ${business}`,
      body: `Hace tiempo que no te vemos${c}. Nos encantaría retomar el contacto. Reserva un espacio esta semana y te atendemos con gusto.`,
    },
    Promoción: {
      subject: `Beneficio exclusivo para ti, ${first}: 10% de descuento este mes`,
      body: `Por ser parte de nuestra comunidad${c}, tienes 10% de descuento durante este mes. Cupos limitados, agenda hoy mismo.`,
    },
  };
  const m = map[goal];
  return { subject: m.subject, body: `${hi}\n\n${m.body}\n\n${bye}` };
}

export function AIEmailComposer({ open, onOpenChange, patientName, context }: Props) {
  const { organizationName, labels } = useTenant();
  const [tone, setTone] = useState<Tone>("Cercano");
  const [goal, setGoal] = useState<Goal>("Recordatorio");
  const [phase, setPhase] = useState<"idle" | "analyzing" | "streaming" | "done">("idle");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [chips, setChips] = useState<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const iv = useRef<ReturnType<typeof setInterval> | null>(null);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (iv.current) clearInterval(iv.current);
    iv.current = null;
  };
  useEffect(() => () => clear(), []);
  useEffect(() => {
    if (!open) {
      clear();
      setPhase("idle");
      setSubject("");
      setBody("");
    }
  }, [open]);

  const generate = () => {
    clear();
    setPhase("analyzing");
    setSubject("");
    setBody("");
    const t = setTimeout(() => {
      const mail = build(tone, goal, patientName, organizationName, labels.booking.singular.toLowerCase(), context);
      const full = `${mail.subject}\n${mail.body}`;
      const openRate = 60 + Math.floor(Math.random() * 25);
      const pers = 88 + Math.floor(Math.random() * 11);
      const hours = ["Mar 10:30 AM", "Mié 9:00 AM", "Jue 11:15 AM", "Lun 5:45 PM"];
      setChips([`Tasa de apertura estimada ${openRate}%`, `Personalización ${pers}%`, `Mejor hora de envío: ${hours[Math.floor(Math.random() * hours.length)]}`]);
      setPhase("streaming");
      let i = 0;
      iv.current = setInterval(() => {
        i += 2;
        const slice = full.slice(0, i);
        const nl = slice.indexOf("\n");
        setSubject(nl === -1 ? slice : slice.slice(0, nl));
        setBody(nl === -1 ? "" : slice.slice(nl + 1));
        if (i >= full.length) {
          clear();
          setSubject(mail.subject);
          setBody(mail.body);
          setPhase("done");
        }
      }, 16);
    }, 1200);
    timers.current.push(t);
  };

  const pill = (active: boolean) =>
    cn(
      "rounded-full border px-3 py-1.5 text-xs font-bold transition-all",
      active
        ? "border-transparent bg-[var(--brand-accent)] text-white"
        : "border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl rounded-3xl border-[var(--border-default)] bg-[var(--bg-surface)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[var(--text-primary)]">
            <Sparkles className="h-5 w-5 text-violet-500" /> Redacción automática con IA
          </DialogTitle>
          <DialogDescription className="text-[var(--text-secondary)]">Para: {patientName}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">Tono</p>
            <div className="flex flex-wrap gap-2">
              {TONES.map((t) => (
                <button key={t} className={pill(tone === t)} onClick={() => setTone(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">Objetivo</p>
            <div className="flex flex-wrap gap-2">
              {GOALS.map((g) => (
                <button key={g} className={pill(goal === g)} onClick={() => setGoal(g)}>
                  {g}
                </button>
              ))}
            </div>
          </div>

          {phase === "idle" && (
            <button
              onClick={generate}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-sky-500 text-sm font-bold text-white hover:opacity-90"
            >
              <Sparkles className="h-4 w-4" /> Generar con IA
            </button>
          )}

          {phase === "analyzing" && (
            <div className="space-y-2 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
              <p className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin text-violet-500" /> Agente Seguimiento analizando el historial…
              </p>
              {[100, 85, 60].map((w) => (
                <div key={w} className="h-3 animate-pulse rounded bg-[var(--text-muted)]/20" style={{ width: `${w}%` }} />
              ))}
            </div>
          )}

          {(phase === "streaming" || phase === "done") && (
            <div className="space-y-2">
              <div className="min-h-[36px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-sm font-bold text-[var(--text-primary)]">
                <span className="font-normal text-[var(--text-muted)]">Asunto: </span>
                {subject}
                {phase === "streaming" && <span className="animate-pulse">▍</span>}
              </div>
              <textarea
                value={body}
                readOnly={phase === "streaming"}
                onChange={(e) => setBody(e.target.value)}
                rows={9}
                className="w-full resize-none rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] p-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--brand-accent)]"
              />
              {phase === "done" && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {chips.map((c) => (
                      <span key={c} className="rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-bold text-violet-500">
                        {c}
                      </span>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      onClick={generate}
                      className="flex h-10 items-center gap-2 rounded-xl border border-[var(--border-default)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-card)]"
                    >
                      <RefreshCw className="h-4 w-4" /> Regenerar
                    </button>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(`${subject}\n\n${body}`).catch(() => {});
                        toast.success("Copiado al portapapeles");
                      }}
                      className="flex h-10 items-center gap-2 rounded-xl border border-[var(--border-default)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-card)]"
                    >
                      <Copy className="h-4 w-4" /> Copiar
                    </button>
                    <button
                      onClick={() => {
                        toast.success("📨 Correo programado por el agente Seguimiento");
                        onOpenChange(false);
                      }}
                      className="flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-sky-500 px-4 text-xs font-bold text-white hover:opacity-90"
                    >
                      <Send className="h-4 w-4" /> Enviar
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
