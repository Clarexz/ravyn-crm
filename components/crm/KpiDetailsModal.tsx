"use client";

import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLabels } from "@/components/crm/TenantProvider";
import { Button } from "@/components/ui/button";
import { AppointmentStatusBadge } from "@/components/crm/AppointmentStatusBadge";
import type { Appointment, Patient } from "@/types/database";

type AppointmentWithPatient = Appointment & {
  patients: Pick<Patient, "full_name" | "phone"> | null;
};

interface KpiDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  appointments: AppointmentWithPatient[];
}

export function KpiDetailsModal({
  isOpen,
  onClose,
  title,
  appointments,
}: KpiDetailsModalProps) {
  const L = useLabels();
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[95vw] max-w-2xl bg-[var(--bg-surface)] border border-[var(--border-default)] p-5 sm:p-8 rounded-3xl shadow-2xl transition-colors">
        <DialogHeader className="mb-6">
          <DialogTitle className="text-xl font-bold text-[var(--text-primary)] tracking-tight transition-colors">
            {title} <span className="ml-2 rounded-full bg-[var(--bg-card)] px-2.5 py-0.5 align-middle text-sm tabular-nums text-[var(--text-secondary)]">{appointments.length}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="mt-4 max-h-[60vh] overflow-y-auto pr-2 space-y-4 no-scrollbar">
          {appointments.length === 0 ? (
            <div className="py-20 text-center bg-[var(--bg-page)] rounded-[32px] border border-[var(--border-default)] transition-colors">
              <p className="text-sm text-[var(--text-secondary)] font-black uppercase tracking-widest transition-colors">Sin registros encontrados</p>
            </div>
          ) : (
            appointments.map((apt) => (
              <div
                key={apt.id}
                className="flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-default)] hover:bg-[var(--bg-card-hover)] transition-all group shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-4">
                    <p className="text-base font-bold text-[var(--text-primary)] truncate transition-colors">
                      {apt.patients?.full_name ?? `${L.contact.singular} sin nombre`}
                    </p>
                    <AppointmentStatusBadge status={apt.status} />
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
                    <p className="text-xs text-[var(--text-secondary)] font-semibold tabular-nums transition-colors">
                      {format(new Date(apt.scheduled_at), "d 'de' MMMM, HH:mm", {
                        locale: es,
                      })}
                    </p>
                    {apt.service && (
                      <p className="text-xs text-[var(--brand-accent-text)] dark:text-[var(--brand-accent)] font-bold transition-colors">
                        {apt.service}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-8 flex justify-end pt-6 border-t border-[var(--border-default)] transition-colors">
          <Button 
            variant="ghost" 
            onClick={onClose} 
            className="h-11 px-8 text-sm font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] rounded-xl transition-all"
          >
            Cerrar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
