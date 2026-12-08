import { createClient } from "@/lib/supabase/client";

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

async function getJson<T>(url: string, init?: RequestInit, timeoutMs = 12000): Promise<T | null> {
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

export interface WriteResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  status?: number;
}

/**
 * El servidor responde 401 tanto si no hay sesión como si el usuario no tiene
 * clínica asignada en la tabla users. Distingue ambos casos desde el navegador.
 */
async function explain401(): Promise<string> {
  try {
    const { data } = await createClient().auth.getUser();
    if (data.user) {
      return `el servidor no encontró una clínica asignada a tu usuario (${data.user.email ?? data.user.id}) en la tabla users`;
    }
  } catch {
    /* sin cliente de Supabase */
  }
  return "tu sesión expiró; vuelve a iniciar sesión";
}

/** POST que conserva el error del servidor: las escrituras nunca se simulan en silencio. */
async function postJson<T>(url: string, body: unknown, timeoutMs = 20000): Promise<WriteResult<T>> {
  if (typeof window === "undefined") return { ok: false, error: "Sin navegador" };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok) {
      const error = res.status === 401 ? await explain401() : json?.error ?? `error ${res.status}`;
      console.error(`[Copilot] POST ${url} falló:`, res.status, json);
      return { ok: false, error, status: res.status };
    }
    return { ok: true, data: json ?? undefined, status: res.status };
  } catch (e) {
    console.error(`[Copilot] POST ${url} falló:`, e);
    return { ok: false, error: ctrl.signal.aborted ? "el servidor tardó demasiado en responder" : "error de red" };
  } finally {
    clearTimeout(t);
  }
}

export function createPatient(full_name: string): Promise<WriteResult<PatientLite>> {
  return postJson<PatientLite>("/api/patients", { full_name, source: "manual", notes: "Registrado por Ravyn Copilot" });
}

export function createAppointment(body: {
  patient_id: string;
  scheduled_at: string;
  duration_minutes: number;
  service: string;
  service_id?: string | null;
  cost_at_booking?: number | null;
}): Promise<WriteResult<{ id: string }>> {
  return postJson<{ id: string }>("/api/appointments", {
    ...body,
    notes: "Agendada por Ravyn Copilot (Agente de Soporte)",
    source: "manual",
    status: "pending",
  });
}
