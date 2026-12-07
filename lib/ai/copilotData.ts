/**
 * Acceso a datos reales del CRM para el copiloto. Todas las funciones son
 * tolerantes a fallos: si la API no responde (sin sesión, sin Supabase, etc.)
 * devuelven null y el copiloto usa respuestas simuladas.
 */

export interface DayAppointment {
  id: string;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  service?: string | null;
  patients?: { full_name: string; phone?: string | null } | null;
}

export interface PatientLite {
  id: string;
  full_name: string;
  phone?: string | null;
  email?: string | null;
  created_at?: string;
}

export interface ServiceLite {
  id: string;
  name: string;
  cost?: number | null;
  active?: boolean;
}

export interface PatientAppointment {
  id: string;
  scheduled_at: string;
  status: string;
  service?: string | null;
}

async function getJson<T>(url: string, init?: RequestInit, timeoutMs = 5000): Promise<T | null> {
  if (typeof window === "undefined") return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export async function fetchDay(date: Date): Promise<DayAppointment[] | null> {
  const data = await getJson<DayAppointment[]>(`/api/appointments?date=${ymd(date)}`);
  return Array.isArray(data) ? data : null;
}

export async function searchPatients(q: string): Promise<PatientLite[] | null> {
  const data = await getJson<PatientLite[]>(`/api/patients?q=${encodeURIComponent(q)}`);
  return Array.isArray(data) ? data : null;
}

export async function fetchPatientAppointments(id: string): Promise<PatientAppointment[] | null> {
  const data = await getJson<PatientAppointment[]>(`/api/patients/${id}/appointments`);
  return Array.isArray(data) ? data : null;
}

export async function fetchServices(): Promise<ServiceLite[] | null> {
  const data = await getJson<ServiceLite[]>(`/api/services?active=true`);
  return Array.isArray(data) ? data : null;
}

export async function createPatient(full_name: string): Promise<PatientLite | null> {
  return getJson<PatientLite>("/api/patients", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ full_name, source: "manual", notes: "Registrado por Ravyn Copilot" }),
  });
}

export async function createAppointment(body: {
  patient_id: string;
  scheduled_at: string;
  duration_minutes: number;
  service: string;
  service_id?: string | null;
  cost_at_booking?: number | null;
}): Promise<{ id: string } | null> {
  return getJson<{ id: string }>("/api/appointments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...body,
      notes: "Agendada por Ravyn Copilot (Agente de Soporte)",
      source: "manual",
      status: "pending",
    }),
  });
}
