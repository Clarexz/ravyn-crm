"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, Copy, Send, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  patientName: string;
  context?: string;
}

const TONES = ["Cercano", "Profesional", "Promocional"] as const;
const GOALS = ["Recordatorio de cita", "Seguimiento de tratamiento", "Reactivación", "Promoción"] as const;
type Tone = (typeof TONES)[number];
type Goal = (typeof GOALS)[number];

function build(tone: Tone, goal: Goal, name: string, ctx?: string): { subject: string; body: string } {
  const first = name.split(" ")[0];
  const c = ctx ? ` (${ctx})` : "";
  const hi = tone === "Cercano" ? `¡Hola ${first}!` : tone === "Profesional" ? `Estimado(a) ${name}:` : `¡${first}, tenemos algo para ti!`;
  const bye = tone === "Cercano" ? "Un abrazo,\nTu equipo de Ravyn Dental" : tone === "Profesional" ? "Atentamente,\nClínica Ravyn Dental" : "¡Te esperamos con una gran sonrisa!\nRavyn Dental";
  const map: Record<Goal, { subject: string; body: string }> = {
    "Recordatorio de cita": {
      subject: `${first}, te esperamos pronto en tu cita`,
      body: `Te recordamos que tienes una cita próxima en nuestra clínica${c}. Si necesitas reagendar, responde a este correo o escríbenos por WhatsApp y con gusto te ayudamos.`,
    },
    "Seguimiento de tratamiento": {
      subject: `¿Cómo vas con tu tratamiento, ${first}?`,
      body: `Queremos saber cómo te has sentido después de tu último procedimiento${c}. Notamos que es buen momento para tu revisión de seguimiento y asegurar que todo avance perfecto.`,
    },
    Reactivación: {
      subject: `${first}, te extrañamos en Ravyn Dental`,
      body: `Hace tiempo que no te vemos${c}. Tu salud bucal es importante y nos encantaría retomar tu plan. Reserva una revisión sin costo esta semana.`,
    },
    Promoción: {
      subject: `Beneficio exclusivo para ti, ${first}: 10% en limpieza + blanqueamiento`,
      body: `Por ser parte de nuestra comunidad${c}, tienes 10% de descuento en limpieza + blanqueamiento durante este mes. Cupos limitados, agenda hoy mismo.`,
    },
  };
  const m = map[goal];
  return { subject: m.subject, body: `${hi}\n\n${m.body}\n\n${bye}` };
}

export function AIEmailComposer({ open, onOpenChange, patientName, context }: Props) {
  const [tone, setTone] = useState<Tone>("Cercano");
  const [goal, setGoal] = useState<Goal>("Recordatorio de cita");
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
    if (!open) { clear(); setPhase("idle"); setSubject(""); setBody(""); }
  }, [open]);

  const generate = () => {
    clear();
    setPhase("analyzing");
    setSubject("");
    setBody("");
    const t = setTimeout(() => {
      const mail = build(tone, goal, patientName, context);
      const full = `${mail.subject}\n${mail.body}`;
      const open = 60 + Math.floor(Math.random() * 25);
      const pers = 88 + Math.floor(Math.random() * 11);
      const hours = ["Mar 10:30 AM", "Mié 9:00 AM", "Jue 11:15 AM", "Lun 5:45 PM"];
      setChips([`Tasa de apertura estimada ${open}%`, `Personalización ${pers}%`, `Mejor hora de envío: ${hours[Math.floor(Math.random() * hours.length)]}`]);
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
    cn("px-3 py-1.5 rounded-full text-xs font-bold border transition-all",
      active ? "bg-[var(--brand-accent)] text-white border-transparent" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-default)] hover:text-[var(--text-primary)]");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-[var(--bg-surface)] border-[var(--border-default)] rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[var(--text-primary)]">
            <Sparkles className="w-5 h-5 text-violet-500" /> Redacción automática con IA
          </DialogTitle>
          <DialogDescription className="text-[var(--text-secondary)]">Para: {patientName}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <p className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-2">Tono</p>
            <div className="flex flex-wrap gap-2">{TONES.map((t) => <button key={t} className={pill(tone === t)} onClick={() => setTone(t)}>{t}</button>)}</div>
          </div>
          <div>
            <p className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-widest mb-2">Objetivo</p>
            <div className="flex flex-wrap gap-2">{GOALS.map((g) => <button key={g} className={pill(goal === g)} onClick={() => setGoal(g)}>{g}</button>)}</div>
          </div>

          {phase === "idle" && (
            <button onClick={generate} className="w-full h-11 rounded-2xl font-bold text-white text-sm flex items-center justify-center gap-2 bg-gradient-to-r from-violet-500 to-sky-500 hover:opacity-90">
              <Sparkles className="w-4 h-4" /> Generar con IA
            </button>
          )}

          {phase === "analyzing" && (
            <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4 space-y-2">
              <p className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-violet-500" /> Agente Redactor analizando historial del paciente…</p>
              {[100, 85, 60].map((w) => <div key={w} className="h-3 rounded bg-[var(--text-muted)]/20 animate-pulse" style={{ width: `${w}%` }} />)}
            </div>
          )}

          {(phase === "streaming" || phase === "done") && (
            <div className="space-y-2">
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-sm font-bold text-[var(--text-primary)] min-h-[36px]">
                <span className="text-[var(--text-muted)] font-normal">Asunto: </span>{subject}
                {phase === "streaming" && <span className="animate-pulse">▍</span>}
              </div>
              <textarea
                value={body}
                readOnly={phase === "streaming"}
                onChange={(e) => setBody(e.target.value)}
                rows={9}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-primary)] text-sm p-3 outline-none focus:border-[var(--brand-accent)] resize-none"
              />
              {phase === "done" && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {chips.map((c) => <span key={c} className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-violet-500/15 text-violet-500">{c}</span>)}
                  </div>
                  <div className="flex gap-2 justify-end pt-1">
                    <button onClick={generate} className="h-10 px-4 rounded-xl text-xs font-bold border border-[var(--border-default)] text-[var(--text-primary)] flex items-center gap-2 hover:bg-[var(--bg-card)]"><RefreshCw className="w-4 h-4" /> Regenerar</button>
                    <button
                      onClick={() => { navigator.clipboard?.writeText(`${subject}\n\n${body}`).catch(() => {}); toast.success("Copiado al portapapeles"); }}
                      className="h-10 px-4 rounded-xl text-xs font-bold border border-[var(--border-default)] text-[var(--text-primary)] flex items-center gap-2 hover:bg-[var(--bg-card)]"><Copy className="w-4 h-4" /> Copiar</button>
                    <button
                      onClick={() => { toast.success("📨 Correo programado por el Agente de Seguimiento"); onOpenChange(false); }}
                      className="h-10 px-4 rounded-xl text-xs font-bold text-white flex items-center gap-2 bg-gradient-to-r from-violet-500 to-sky-500 hover:opacity-90"><Send className="w-4 h-4" /> Enviar</button>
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
