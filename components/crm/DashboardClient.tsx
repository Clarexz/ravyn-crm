"use client";

import Link from "next/link";
import { Calendar, CalendarCheck, Clock, UserX, ArrowRight } from "lucide-react";
import { useLabels } from "@/components/crm/TenantProvider";
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, subDays, isWithinInterval, isAfter } from "date-fns";
import { es } from "date-fns/locale";
import { BriefingCard } from "@/components/crm/BriefingCard";
import { KpiCard } from "@/components/crm/KpiCard";
import { AppointmentStatusBadge } from "@/components/crm/AppointmentStatusBadge";
import { useState, useEffect } from "react";
import { KpiDetailsModal } from "@/components/crm/KpiDetailsModal";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { bookingToAppointment } from "@/lib/supabase/mappers";
import type { Appointment, Booking, Patient } from "@/types/database";

type AppointmentWithPatient = Appointment & {
  patients: Pick<Patient, "full_name" | "phone"> | null;
};

interface DashboardClientProps {
  appointments: AppointmentWithPatient[];
  organizationId: string;
}

export function DashboardClient({ appointments: initialAppointments, organizationId }: DashboardClientProps) {
  const L = useLabels();
  const [activeModal, setActiveModal] = useState<{ title: string; appointments: AppointmentWithPatient[] } | null>(null);
  const [appointments, setAppointments] = useState(initialAppointments);

  // Sync with real-time database changes
  useEffect(() => {
    setAppointments(initialAppointments);
    
    if (!organizationId) return;

    const supabase = createClient();
    const channel = supabase
      .channel('dashboard-realtime')
      .on(
        'postgres_changes',
        {
          event: '*', // Escuchamos INSERT, UPDATE y DELETE
          schema: 'public',
          table: 'bookings',
          filter: `organization_id=eq.${organizationId}`
        },
        async (payload) => {
          console.log("Cambio detectado en Dashboard:", payload);
          
          if (payload.eventType === 'INSERT') {
            const booking = payload.new as Booking;
            const { data: contact } = booking.contact_id
              ? await supabase
                  .from('contacts')
                  .select('full_name, phone')
                  .eq('id', booking.contact_id)
                  .eq('organization_id', organizationId)
                  .single()
              : { data: null };

            const newAppt: AppointmentWithPatient = {
              ...bookingToAppointment(booking),
              patients: contact
                ? { full_name: contact.full_name, phone: contact.phone ?? undefined }
                : { full_name: "Sin nombre", phone: undefined }
            };
            
            setAppointments(prev => [...prev, newAppt]);
          } else if (payload.eventType === 'UPDATE') {
            setAppointments(prev => prev.map(a => a.id === payload.new.id ? { ...a, ...bookingToAppointment(payload.new as Booking) } : a));
          } else if (payload.eventType === 'DELETE') {
            setAppointments(prev => prev.filter(a => a.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [initialAppointments, organizationId]);

  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
  const thirtyDaysAgo = subDays(now, 30);

  const todayAppts = appointments.filter((a) => {
    const d = new Date(a.scheduled_at);
    return isWithinInterval(d, { start: todayStart, end: todayEnd }) && a.status !== "cancelled";
  });

  const weekAppts = appointments.filter((a) => {
    const d = new Date(a.scheduled_at);
    return isWithinInterval(d, { start: weekStart, end: weekEnd }) && a.status !== "cancelled";
  });

  const pendingAppts = appointments.filter((a) => a.status === "pending");

  const noShowAppts = appointments.filter(
    (a) => a.status === "no_show" && new Date(a.scheduled_at) >= thirtyDaysAgo,
  );

  const upcomingToday = [...todayAppts]
    .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())
    .slice(0, 5);

  const pendingList = [...pendingAppts]
    .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())
    .slice(0, 5);

  const upcomingWeek = appointments
    .filter(a => isAfter(new Date(a.scheduled_at), todayEnd) && isWithinInterval(new Date(a.scheduled_at), { start: todayStart, end: weekEnd }) && a.status !== "cancelled")
    .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())
    .slice(0, 6);

  const dayLabel = (d: string) => format(new Date(d), "eee d MMM", { locale: es });

  const Row = ({ apt, when }: { apt: AppointmentWithPatient; when: string }) => (
    <li className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 hover:bg-[var(--bg-card-hover)]">
      <span className="w-14 shrink-0 text-sm font-bold tabular-nums text-[var(--text-primary)]">{when}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">{apt.patients?.full_name ?? `${L.contact.singular} sin nombre`}</span>
        {apt.service && <span className="block truncate text-xs text-[var(--text-secondary)]">{apt.service}</span>}
      </span>
      <AppointmentStatusBadge status={apt.status} />
    </li>
  );

  const Panel = ({ title, icon: Icon, count, href, children, className }: { title: string; icon: typeof Calendar; count: number; href?: string; children: React.ReactNode; className?: string }) => (
    <section className={cn("flex flex-col rounded-3xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4 shadow-sm sm:p-6", className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <Icon className="h-4 w-4 text-[var(--text-muted)]" aria-hidden /> {title}
          <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--text-secondary)]">{count}</span>
        </h2>
        {href && (
          <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--brand-accent)] hover:underline">
            Ver todo <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </div>
      {children}
    </section>
  );

  const Empty = ({ icon: Icon, text }: { icon: typeof Calendar; text: string }) => (
    <div className="flex min-h-[8rem] flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-default)] text-center">
      <Icon className="h-6 w-6 text-[var(--text-muted)]" aria-hidden />
      <p className="text-sm text-[var(--text-secondary)]">{text}</p>
    </div>
  );

  return (
    <div className="space-y-5 pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">Panel de Control</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Resumen operativo y métricas clave</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard title={`${L.booking.plural} hoy`} value={todayAppts.length} subtitle={todayAppts.length === 0 ? "Agenda libre" : `Siguiente: ${format(new Date(upcomingToday[0].scheduled_at), "HH:mm")}`} icon={Calendar} tone={todayAppts.length > 0 ? "good" : "neutral"} onClick={() => setActiveModal({ title: `${L.booking.plural} de hoy`, appointments: todayAppts })} />
        <KpiCard title="Esta semana" value={weekAppts.length} subtitle="Total en la semana" icon={CalendarCheck} tone={weekAppts.length > 0 ? "good" : "neutral"} onClick={() => setActiveModal({ title: `${L.booking.plural} de esta semana`, appointments: weekAppts })} />
        <KpiCard title="Pendientes" value={pendingAppts.length} subtitle="Por confirmar" icon={Clock} tone={pendingAppts.length === 0 ? "good" : pendingAppts.length > 4 ? "bad" : "warn"} onClick={() => setActiveModal({ title: `${L.booking.plural} pendientes`, appointments: pendingAppts })} />
        <KpiCard title="No shows" value={noShowAppts.length} subtitle="Últimos 30 días" icon={UserX} tone={noShowAppts.length === 0 ? "good" : noShowAppts.length > 3 ? "bad" : "warn"} onClick={() => setActiveModal({ title: `${L.booking.plural} con no-show`, appointments: noShowAppts })} />
      </div>

      <BriefingCard />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel title={`${L.booking.plural} de hoy`} icon={Calendar} count={todayAppts.length} href="/appointments">
          {upcomingToday.length > 0 ? (
            <ul className="divide-y divide-[var(--border-default)]/60">
              {upcomingToday.map((apt) => <Row key={apt.id} apt={apt} when={format(new Date(apt.scheduled_at), "HH:mm")} />)}
            </ul>
          ) : (
            <Empty icon={Calendar} text={`Sin ${L.booking.plural.toLowerCase()} para hoy`} />
          )}
        </Panel>

        <Panel title="Por confirmar" icon={Clock} count={pendingAppts.length} href="/appointments">
          {pendingList.length > 0 ? (
            <ul className="divide-y divide-[var(--border-default)]/60">
              {pendingList.map((apt) => <Row key={apt.id} apt={apt} when={dayLabel(apt.scheduled_at)} />)}
            </ul>
          ) : (
            <Empty icon={CalendarCheck} text="Nada pendiente por confirmar" />
          )}
        </Panel>

        <Panel title="Próximos días de la semana" icon={CalendarCheck} count={upcomingWeek.length} className="xl:col-span-2">
          {upcomingWeek.length > 0 ? (
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
              {upcomingWeek.map((apt) => (
                <li key={apt.id} className="flex min-h-14 items-center gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2">
                  <span className="w-16 shrink-0 text-xs font-bold capitalize leading-tight text-[var(--brand-accent-text)] dark:text-[var(--brand-accent)]">
                    {format(new Date(apt.scheduled_at), "eee d", { locale: es })}
                    <span className="block tabular-nums text-[var(--text-secondary)]">{format(new Date(apt.scheduled_at), "HH:mm")}</span>
                  </span>
                  <span className="min-w-0 truncate text-sm font-semibold text-[var(--text-primary)]">{apt.patients?.full_name ?? `${L.contact.singular} sin nombre`}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={CalendarCheck} text={`No hay más ${L.booking.plural.toLowerCase()} programadas esta semana`} />
          )}
        </Panel>
      </div>

      {activeModal && (
        <KpiDetailsModal
          isOpen={!!activeModal}
          onClose={() => setActiveModal(null)}
          title={activeModal.title}
          appointments={activeModal.appointments}
        />
      )}
    </div>
  );
}
