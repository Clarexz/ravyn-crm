// Modo demo: todos los datos son simulados y preprogramados, sin Supabase ni LLM reales.
// Dueno: agente maestro. Por defecto el modo demo esta ACTIVO; para datos reales
// definir RAVYN_DATA_MODE=live (ver docs/v2/decisiones.md, D-08).
export function isDemoMode(): boolean {
  // NEXT_PUBLIC_RAVYN_DATA_MODE lo inyecta next.config.mjs para que el navegador tambien lo vea.
  return (process.env.RAVYN_DATA_MODE ?? process.env.NEXT_PUBLIC_RAVYN_DATA_MODE) !== "live";
}

// Identidades fijas de la organizacion y el usuario de demo.
export const DEMO_ORG_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_OTHER_ORG_ID = "00000000-0000-4000-8000-000000000002";
export const DEMO_USER_ID = "00000000-0000-4000-8000-0000000000a1";

// Cuentas demo: cada una es un negocio de otro giro con sus propios servicios, clientes y secciones.
// La cookie (httpOnly) solo recuerda cual se eligio; no es una frontera de seguridad (el modo demo no tiene sesiones).
export const DEMO_ACCOUNT_COOKIE = "ravyn_demo_account";
export const DEMO_ACCOUNTS = [
  { id: "health", business: "Clínica Dental Sonrisa", sector: "Salud / Clínicas", description: "Pacientes, citas, tratamientos y presupuestos de odontología.", user: "Administrador de la clínica" },
  { id: "restaurant", business: "Restaurante La Brasa", sector: "Restaurantes", description: "Reservaciones, comensales, mesas y eventos de grupo.", user: "Gerente del restaurante" },
  { id: "real_estate", business: "Inmobiliaria Horizonte", sector: "Inmobiliarias", description: "Prospectos, visitas, propiedades y negociaciones.", user: "Director comercial" },
  { id: "professional_services", business: "Despacho Profesional", sector: "Servicios profesionales", description: "Clientes, consultorías, propuestas y seguimiento de proyectos.", user: "Socio administrador" },
] as const;
export type DemoAccountId = (typeof DEMO_ACCOUNTS)[number]["id"];
export function isDemoAccountId(value: unknown): value is DemoAccountId {
  return DEMO_ACCOUNTS.some((a) => a.id === value);
}

// Usuarios de demo por negocio (solo para cambiar de usuario rapido en la demo). El rol real lo resuelve
// lib/supabase/auth.ts con ravyn_demo_role; ravyn_demo_user solo elige que perfil staff se usa y que nombre se muestra.
export const DEMO_ROLE_COOKIE = "ravyn_demo_role";
export const DEMO_USER_COOKIE = "ravyn_demo_user";
export type DemoUserRole = "admin" | "staff";
export type DemoUser = { id: string; name: string; title: string; role: DemoUserRole; profile: "admin" | "reception" | "assistant" };
export const DEMO_USERS: Record<DemoAccountId, readonly DemoUser[]> = {
  health: [
    { id: "health-admin", name: "Dra. Elena Robles", title: "Directora de la clínica", role: "admin", profile: "admin" },
    { id: "health-reception", name: "Jorge Medina", title: "Recepcionista", role: "staff", profile: "reception" },
    { id: "health-assistant", name: "Karla Durán", title: "Asistente dental", role: "staff", profile: "assistant" },
  ],
  restaurant: [
    { id: "restaurant-admin", name: "Mauricio Salas", title: "Gerente del restaurante", role: "admin", profile: "admin" },
    { id: "restaurant-host", name: "Paola Rivera", title: "Anfitriona", role: "staff", profile: "reception" },
    { id: "restaurant-captain", name: "Luis Cortés", title: "Capitán de meseros", role: "staff", profile: "assistant" },
  ],
  real_estate: [
    { id: "real_estate-admin", name: "Andrea Montoya", title: "Directora comercial", role: "admin", profile: "admin" },
    { id: "real_estate-advisor", name: "Diego Herrera", title: "Asesor inmobiliario", role: "staff", profile: "reception" },
    { id: "real_estate-assistant", name: "Valeria Núñez", title: "Asistente de ventas", role: "staff", profile: "assistant" },
  ],
  professional_services: [
    { id: "professional_services-admin", name: "Ricardo Paredes", title: "Socio administrador", role: "admin", profile: "admin" },
    { id: "professional_services-consultant", name: "Sofía Lara", title: "Consultora sénior", role: "staff", profile: "reception" },
    { id: "professional_services-assistant", name: "Emilio Ríos", title: "Asistente administrativo", role: "staff", profile: "assistant" },
  ],
};
export function findDemoUser(account: string | undefined, userId: string | undefined): DemoUser | undefined {
  if (!isDemoAccountId(account)) return undefined;
  return DEMO_USERS[account].find((u) => u.id === userId);
}
