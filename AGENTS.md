# Agentes de IA de Ravyn CRM

Los agentes del CRM se describen en **[`agents.config.json`](./agents.config.json)**. El código de ejecución vive en `lib/agents/*` y la interfaz en `components/crm/agents/*` (Centro de Agentes, bandeja de aprobaciones) y `components/ai/*` (barra por pestaña, insignias, copiloto y redacción de correos).

En modo demo (sin Supabase) las respuestas de IA de `components/ai/*` son simuladas y preprogramadas.

## ¿Qué contiene el archivo?

| Sección | Para qué sirve |
|---|---|
| `defaults` | Valores comunes: modelo base, idioma (es-MX), temperatura, reintentos. |
| `agents` | Los agentes: **id** (igual que `AgentName` en `types/database.ts`), modelo, rol, herramientas y disparadores. |
| `orchestration` | El orquestador, el flujo de relevos (`flow`), qué agente atiende cada pestaña (`viewAssignments`) y la aprobación humana. |
| `memory` | Memoria compartida entre agentes. |
| `guardrails` | Reglas de seguridad: sin datos sensibles, tope de mensajes por día y horario permitido. |
| `logging` | Qué se registra y si se muestra en el dashboard. |

## Los 6 agentes

| Agente (id) | Qué hace | Pestaña donde trabaja |
|---|---|---|
| **Orquestador** (`orchestrator`) | Clasifica la petición y la turna al especialista. | Configuración, Centro de Agentes |
| **Recepcionista** (`receptionist`) | Busca contactos, da de alta nuevos y registra notas. | Contactos (Pacientes, Clientes…) |
| **Ventas** (`sales`) | Cotiza presupuestos, abre oportunidades y calcula la probabilidad de cierre. | Presupuestos |
| **Agenda** (`booking`) | Consulta disponibilidad y crea, reprograma o cancela citas. | Citas |
| **Seguimiento** (`follow_up`) | Detecta oportunidades detenidas y programa recordatorios. | Embudo |
| **Analista** (`analyst`) | Métricas, ingresos y resumen ejecutivo. | Dashboard, Servicios, Reportes |

## Cómo se orquestan

```
Recepcionista ─▶ Agenda ─▶ Seguimiento ─▶ Ventas ─▶ Analista
 (registra)     (agenda)   (recuerda)     (cierra)   (mide)
```

Las acciones sensibles (crear/reprogramar/cancelar citas, abrir oportunidades, cambiar de etapa) pasan por **aprobación humana** (`humanInTheLoop`) en la bandeja del Centro de Agentes.

## ¿Cómo se agrega o cambia un agente?

1. Agrega el agente en `lib/agents` (nombre, herramientas permitidas en `permissions.ts`) y su metadato en `lib/agents/ui.ts`.
2. Agrega un objeto en `agents` de `agents.config.json` con el mismo `id`, e inclúyelo en `orchestration.flow`.
3. Para asignarlo a una pestaña, edita `orchestration.viewAssignments` y el texto en `lib/ai/routeContext.ts`.
