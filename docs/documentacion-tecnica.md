# Documentación técnica de Ravyn CRM

Actualizado: 2026-12-10. Versión editable: [Documentación técnica de Ravyn CRM](https://claude.ai/artifact/TngzHuPdPNGpmxA7wAZt43).

## Resumen

Ravyn CRM es una aplicación web multi-clínica para consultorios dentales en México: pacientes, agenda de citas, catálogo de servicios, presupuestos familiares con PDF y reportes. Corre sobre Next.js 14 y Supabase (PostgreSQL), y se conecta con flujos de n8n que agendan citas desde WhatsApp.

Sobre ese núcleo real hay una capa de IA de demostración: un centro de agentes, un copiloto conversacional, lead scoring y redacción de correos. Esa capa no llama a ningún modelo de lenguaje; simula el comportamiento con reglas y datos reales del CRM cuando están disponibles.

| Módulo | Ruta | Estado |
| --- | --- | --- |
| Dashboard con KPIs | `/dashboard` | Datos reales, actualización en tiempo real |
| Citas (calendario) | `/appointments` | Datos reales, actualización en tiempo real |
| Pacientes y perfil | `/patients` | Datos reales |
| Servicios | `/services` | Datos reales |
| Presupuestos familiares + PDF | `/budgets` | Datos reales |
| Reportes | `/reports` | Datos reales |
| Configuración y staff | `/settings` | Datos reales |
| Agentes IA | `/ai-agents` | Simulado |
| Lead Scoring IA | `/ai-insights` | Simulado, datos de ejemplo fijos |
| Copiloto flotante | todas las vistas | Simulado, consulta y escribe datos reales |

## Arquitectura

Es un monolito Next.js con App Router: la misma aplicación sirve las páginas, expone la API REST interna en `app/api/` y recibe los webhooks de n8n. Supabase aporta autenticación, base de datos y eventos en tiempo real.

```
                 +---------------------------------------------+
         +-----> | Navegador del staff                         |
         |       | vistas cliente, copiloto IA demo, Realtime  |
         |       +---------------------------------------------+
         |                         | HTTP con cookie de sesión
         |                         v
         |       +---------------------------------------------+        +-----------+
         |       | Next.js 14 en Vercel                        |  POST  | n8n       |
         |       |  Middleware | Páginas RSC | API REST |      | <----- | agenda por|
         |       |  Webhooks n8n                               |        | WhatsApp  |
         |       |  getClinicContext(): sesión -> clinic_id    |        +-----------+
         |       |  -> cliente admin                           |
         |       +---------------------------------------------+
         |                         | service role, filtro por clinic_id
         |                         v
         |       +---------------------------------------------+
         +------ | Supabase: Realtime | PostgreSQL | Auth      |
                 +---------------------------------------------+
```

Las lecturas y escrituras de negocio pasan por el servidor, con la llave admin y el filtro de clínica. El navegador usa Supabase directamente solo para iniciar y cerrar sesión, suscribirse a Realtime (filtrado por `clinic_id`) y, al llegar una cita nueva, leer el nombre del paciente; esa lectura queda sujeta a RLS y, si falla, muestra "Paciente Nuevo".

### Capas

1. **Middleware** (`middleware.ts`). En cada petición refresca la sesión de Supabase con `@supabase/ssr`. Sin sesión redirige a `/login`; con sesión, `/login` redirige a `/`.
2. **Páginas** (`app/(dashboard)/*/page.tsx`). Son Server Components: obtienen el contexto de la clínica, consultan la base de datos y pasan los datos a un componente cliente (`components/crm/*Client.tsx`) que maneja la interacción. Cada ruta tiene un `loading.tsx` con spinner.
3. **API interna** (`app/api/*`). Route handlers REST por recurso (pacientes, citas, servicios, presupuestos, clínica y staff). Todos empiezan con `getClinicContext()` y responden 401 si no hay sesión.
4. **Acceso a datos** (`lib/supabase/`). Tres clientes: navegador (anon key), servidor con cookies de sesión, y admin con service role, que solo existe en el servidor.
5. **Integraciones** (`lib/n8n/`, `app/api/webhooks/n8n/`). Entrada y salida de eventos de citas con n8n.
6. **Capa de IA demo** (`lib/ai/`, `components/ai/`, `agents.config.json`). Ver la sección de funciones de IA.

### Estructura del repositorio

| Carpeta | Contenido |
| --- | --- |
| `app/(auth)/login` | Pantalla de inicio de sesión |
| `app/(dashboard)/` | Layout con sidebar y header, y una carpeta por módulo |
| `app/api/` | Route handlers REST y webhooks de n8n |
| `components/crm/` | Componentes de negocio: clientes de cada vista, modales, calendario, selector de horario |
| `components/ai/` | Copiloto, centro de agentes, lead scoring, redactor de correos, insignias de IA |
| `components/ui/` | Primitivas de shadcn/ui sobre Radix |
| `lib/supabase/` | Clientes de Supabase y `getClinicContext()` |
| `lib/ai/` | Motor del copiloto, contexto por vista, bus de eventos |
| `lib/n8n/` | Llamadas salientes a webhooks de n8n |
| `types/database.ts` | Tipos TypeScript compartidos del modelo de datos |
| `docs/` | Plan original, notas de sesión y especificación de la v2 |

### Flujo de una petición

Una página o un fetch del cliente llega al servidor; `getClinicContext()` valida al usuario con su cookie, busca su fila en `users` para obtener `clinic_id` y devuelve un cliente admin. Cada consulta filtra explícitamente con `.eq("clinic_id", ctx.clinicId)`. Después de una escritura, el cliente llama `router.refresh()` para que el Server Component vuelva a consultar.

Las vistas de Dashboard y Citas además se suscriben a `postgres_changes` de Supabase Realtime, así que una cita creada por n8n desde WhatsApp aparece sin recargar.

## Tecnologías

Versiones tomadas de `package.json`.

| Área | Tecnología | Versión | Uso |
| --- | --- | --- | --- |
| Framework | Next.js (App Router) | 14.2.35 | Páginas, API y middleware en un solo proyecto |
| UI | React | 18 | Componentes |
| Lenguaje | TypeScript | 5 | Tipado de todo el código |
| Backend | Supabase (PostgreSQL, Auth, Realtime) | supabase-js 2.105, ssr 0.10 | Base de datos, sesiones, eventos en vivo |
| Estilos | Tailwind CSS | 3.4 | Estilos utilitarios con variables CSS por tema |
| Componentes | shadcn/ui sobre Radix UI | — | Diálogos, menús, tabs, selects, toasts |
| Temas | next-themes | 0.4 | Modo claro y oscuro |
| Formularios | react-hook-form + zod | 7.75 / 4.4 | Validación de formularios |
| Calendario | FullCalendar | 6.1 | Vistas de día, semana y mes en Citas |
| Gráficas | Recharts | 3.8 | Dashboard, reportes y lead scoring |
| Animación | Framer Motion | 12.38 | Transiciones de la capa de IA |
| PDF | jsPDF + html2canvas | 4.2 / 1.4 | Exportar presupuestos |
| Fechas | date-fns | 4.1 | Formato en español y cálculo de horarios |
| Iconos | lucide-react | 1.14 | Iconografía |
| Notificaciones | sonner | 2.0 | Toasts |
| Automatización | n8n | externo | Agenda desde WhatsApp y recordatorios |
| Despliegue | Vercel | — | Hosting de la app (según el historial de commits) |

## Modelo de datos

Nueve tablas en PostgreSQL (Supabase). Todas las tablas de negocio cuelgan de `clinics` mediante `clinic_id`, que es la llave del aislamiento entre clínicas. Los tipos están en `types/database.ts`; el DDL original está en `docs/ravyn-crm-plan.md`, y `services` y presupuestos se crearon después directamente en Supabase.

| Tabla | Propósito | Campos clave |
| --- | --- | --- |
| `clinics` | Tenant: una clínica | `name`, `subdomain`, `plan` |
| `users` | Staff del CRM, ligado a Supabase Auth por `id` | `clinic_id`, `full_name`, `role` (`admin` o `staff`) |
| `patients` | Pacientes de la clínica | `full_name`, `phone`, `email`, `notes`, `source` (`whatsapp`, `web`, `manual`) |
| `services` | Catálogo de tratamientos | `name`, `cost`, `color`, `active` |
| `appointments` | Citas | `patient_id`, `scheduled_at`, `duration_minutes`, `status`, `service_id`, `cost_at_booking`, `source`, `n8n_execution_id` |
| `appointment_logs` | Bitácora de cambios de estado | `appointment_id`, `changed_by`, `old_status`, `new_status` |
| `budgets` | Presupuesto familiar | `budget_number`, `responsible_*`, `status`, `subtotal`, `discount_*`, `total`, `validity_days`, `expires_at` |
| `budget_members` | Integrantes de un presupuesto | `budget_id`, `full_name`, `relationship` |
| `budget_services` | Servicios por integrante | `budget_member_id`, `service_id`, `sessions`, `unit_price`, `is_manual_price` |

**Estados de cita:** `pending`, `confirmed`, `cancelled`, `completed`, `no_show`. Cada cambio de estado hecho desde el CRM escribe una fila en `appointment_logs`.

**Estados de presupuesto:** `draft`, `active`, `accepted`, `expired`. `expires_at` se calcula al crear: fecha actual más `validity_days`.

**Snapshots de precio.** Una cita guarda el nombre del servicio (`service`) y su costo (`cost_at_booking`) al momento de agendar, además de la llave foránea `service_id`. Un presupuesto guarda `name` y `unit_price` por servicio. Así, cambiar el catálogo no altera citas ni presupuestos ya emitidos.

**Borrados.** `appointments.patient_id` y `appointments.service_id` usan `ON DELETE SET NULL`: borrar un paciente o servicio no borra su historial de citas.

## Funciones de IA (demo)

Ninguna función de IA llama a un modelo de lenguaje. La capa reproduce cómo se vería un sistema multiagente, con reglas deterministas y datos reales del CRM cuando la API responde. El diseño del sistema real está descrito en `agents.config.json` y en `docs/v2/plan-implementacion-v2.md`.

### Configuración de agentes

`agents.config.json` define cuatro agentes, un orquestador y las reglas comunes. La UI lee este archivo para mostrar nombres, modelos y qué agente atiende cada vista, así que cambiarlo cambia lo que ve el usuario sin tocar código.

| Agente | Modelo declarado | Rol | Vistas asignadas |
| --- | --- | --- | --- |
| Ventas | claude-opus | Probabilidad de cierre de presupuestos y siguiente acción | Pacientes, Presupuestos |
| Soporte | claude-haiku | Dudas de pacientes y agenda de citas | Configuración |
| Analista | claude-opus | Insights y alertas de citas, ingresos y servicios | Dashboard, Servicios, Reportes |
| Seguimiento | claude-sonnet | Recordatorios, post-tratamiento y reactivación | Citas |

El archivo también declara el flujo de relevos (Soporte, Seguimiento, Ventas, Analista), aprobación humana para `enviar_whatsapp` y `crear_cita`, y límites como dos mensajes por paciente al día en horario de 08:00 a 20:00. Estas reglas son declarativas: hoy solo se muestran en la UI.

### Componentes

| Función | Archivos | Cómo funciona |
| --- | --- | --- |
| Centro de agentes (`/ai-agents`) | `AgentsCenterClient.tsx` | Muestra los agentes del JSON, su actividad y el flujo de relevos animado con temporizadores |
| Barra de agente por vista | `AgentContextBar.tsx`, `lib/ai/routeContext.ts` | Según la ruta, muestra el agente asignado, mensajes de estado rotativos y acciones rápidas |
| Copiloto flotante | `AICopilot.tsx`, `lib/ai/copilotBrain.ts`, `lib/ai/copilotData.ts` | Chat disponible en todas las vistas; ver abajo |
| Lead scoring (`/ai-insights`) | `LeadScoringClient.tsx` | Doce prospectos de ejemplo fijos clasificados como caliente (70 o más), tibio (40 a 69) o frío |
| Insights del paciente | `PatientAIInsights.tsx` | Score, probabilidad de cierre y riesgo de abandono derivados de un hash del paciente: estables pero no predictivos |
| Insignias de IA | `AIBadge.tsx` | Etiqueta de score en listas, también por hash (`hashScore`) |
| Redactor de correos | `AIEmailComposer.tsx` | Plantillas por tono y objetivo, mostradas con efecto de escritura |

### Copiloto

`copilotBrain.ts` es un enrutador de intenciones: normaliza el texto, lo compara contra unas veinte intenciones por expresiones regulares (agendar, reprogramar, disponibilidad, agenda del día, buscar paciente, KPIs, ingresos, ausencias, entre otras) y arma la respuesta con pasos visibles, acciones y sugerencias.

Para agendar, extrae paciente, fecha, hora y servicio del texto, revisa los huecos reales del día (horario de 9:00 a 19:00) y propone una cita. Si el usuario confirma, `executeBooking()` reutiliza o crea al paciente, crea la cita vía `/api/appointments` y vuelve a leer la agenda para verificar. Las escrituras nunca se simulan: si la API falla, el copiloto lo dice.

Las vistas se comunican con el copiloto por `lib/ai/copilotBus.ts`: `askCopilot()` emite un evento de ventana que abre el chat con una pregunta, y `setDashboardSnapshot()` publica los KPIs para que el copiloto los explique con los números reales.

## Decisiones técnicas

| Decisión | Por qué | Costo o riesgo |
| --- | --- | --- |
| Supabase como fuente de verdad, en lugar de Google Sheets | El CRM necesita autenticación, relaciones y consultas que Sheets no ofrece; n8n ya sabía escribir a Supabase por PostgREST | Los flujos de n8n que escribían a Sheets tuvieron que apuntar también a Supabase |
| Multi-tenant con `clinic_id` en cada tabla | Una sola base sirve a varias clínicas sin mezclar datos | Toda consulta debe filtrar por clínica |
| Aislamiento en código, no en RLS | Las políticas RLS esperan `clinic_id` dentro del JWT, pero ese claim requiere un Auth Hook que no se configuró; con el cliente de sesión, RLS bloqueaba incluso leer el propio perfil | El servidor usa la service role key y salta RLS. Un `.eq("clinic_id")` olvidado expone datos de otra clínica. Migrar a RLS cuando exista el claim |
| Next.js monolito con Server Components | Las páginas consultan en el servidor y no exponen la llave admin; API y UI viven en un repo y un despliegue | Cada cambio de pestaña espera al servidor; se mitigó con `loading.tsx` por ruta |
| Snapshots de precio en citas y presupuestos | El historial no debe cambiar cuando cambia el catálogo | Datos duplicados de nombre y costo |
| Realtime solo en Dashboard y Citas | Son las vistas donde entran citas desde WhatsApp sin intervención del staff | Otras vistas se actualizan al recargar o con `router.refresh()` |
| PDF en el navegador con html2canvas + jsPDF | No requiere servicio de PDF en el servidor; el PDF es igual a lo que se ve en pantalla | El PDF es una imagen: el texto no se puede seleccionar |
| IA simulada y configurable por JSON | Proyecto de clase: muestra la experiencia sin costo de API ni riesgo de enviar datos de pacientes a un tercero | No hay inteligencia real; los scores son ilustrativos |
| Interfaz sobria en español de México, tema claro y oscuro | Usuarios de clínica, no técnicos; textos y montos en es-MX | — |

## Cómo correrlo

### Requisitos

- Node.js 18 o superior y npm.
- Un proyecto de Supabase con las tablas del modelo de datos y al menos una fila en `clinics`.
- Un usuario en Supabase Auth con su fila correspondiente en `users` (mismo `id`, con `clinic_id` y `role`). No hay registro público: las cuentas se crean a mano.
- Opcional: una instancia de n8n para la agenda por WhatsApp.

### Variables de entorno

Copiar `.env.example` a `.env.local` y llenar:

| Variable | Uso | Expuesta al navegador |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto de Supabase | Sí |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Llave pública para sesión y Realtime | Sí |
| `SUPABASE_SERVICE_ROLE_KEY` | Cliente admin del servidor | No, nunca debe llevar prefijo `NEXT_PUBLIC_` |
| `N8N_WEBHOOK_SECRET` | Secreto compartido en el encabezado `X-Webhook-Secret` | No |
| `N8N_WEBHOOK_APPOINTMENT_CREATED` | URL del webhook de n8n para citas creadas | No |
| `N8N_WEBHOOK_APPOINTMENT_CANCELLED` | URL del webhook de n8n para citas canceladas | No |

### Comandos

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # compilación de producción
npm run start    # servir la compilación
npm run lint
```

### Despliegue

La app se despliega en Vercel: se conecta el repositorio y se cargan las mismas variables de entorno en el proyecto. Para que Realtime funcione, la tabla `appointments` debe estar en la publicación de Realtime de Supabase.

### Integración con n8n

| Dirección | Endpoint | Qué hace |
| --- | --- | --- |
| n8n hacia CRM | `POST /api/webhooks/n8n/appointment-created` | Recibe `nombre`, `whatsapp`, `servicio`, `sucursal`, `inicio`, `fin`. Busca la clínica por nombre, busca o crea al paciente, liga el servicio del catálogo y crea la cita como `confirmed` con origen `whatsapp` |
| n8n hacia CRM | `POST /api/webhooks/n8n/appointment-updated` | Valida `X-Webhook-Secret` y por ahora solo registra el evento |
| CRM hacia n8n | `lib/n8n/webhooks.ts` | Funciones para avisar a n8n de citas creadas o canceladas, con el secreto en el encabezado |

## Limitaciones y trabajo futuro

**Limitaciones conocidas en el código actual:**

- El aislamiento entre clínicas depende de que cada consulta filtre por `clinic_id`; RLS está definido pero no se aplica desde el servidor.
- El webhook `appointment-created` no valida `X-Webhook-Secret`, a diferencia de `appointment-updated`. Cualquiera que conozca la URL puede crear citas.
- Si la sucursal no coincide por nombre, ese webhook asigna la cita a la primera clínica de la tabla.
- `POST /api/appointments/[id]/remind` simula el envío del recordatorio; no llama a n8n.
- `appointment-updated` acepta el evento pero no actualiza la cita.
- Horarios de atención fijos en código: 9:00 a 18:00 en el selector de horario y 9:00 a 19:00 en el copiloto.
- Toda la capa de IA es simulada; los scores por hash no reflejan comportamiento real.
- No hay pruebas automatizadas en el repositorio.

**Trabajo futuro planeado** (según `docs/v2/plan-implementacion-v2.md`):

1. Schema universal para otras industrias además de clínicas dentales.
2. Motor multiagente real con catálogo de herramientas, conectado a la configuración de `agents.config.json`.
3. Gobernanza y aprobación humana de acciones sensibles, con bandeja de aprobaciones.
4. Paquetes de módulos por industria.
5. Pipeline de ventas y Agente Analista con datos reales.
6. Pruebas de integración de punta a punta.

Antes de cualquier uso con datos reales de pacientes conviene configurar el Auth Hook de Supabase para activar RLS y proteger el webhook de entrada con el secreto.
