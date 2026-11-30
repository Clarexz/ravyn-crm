# Agentes de IA de Ravyn CRM

Todos los agentes del CRM se configuran y orquestan desde un solo archivo: **[`agents.config.json`](./agents.config.json)**.

## ¿Qué contiene el archivo?

| Sección | Para qué sirve |
|---|---|
| `defaults` | Valores comunes a todos los agentes: modelo base, idioma (es-MX), temperatura, reintentos. |
| `agents` | La lista de agentes. Cada uno define su **modelo**, **rol**, **herramientas** (`tools`) y **disparadores** (`triggers`). |
| `orchestration` | El **orquestador** que decide qué agente atiende cada evento y el **flujo de relevos** (handoffs) entre agentes. |
| `memory` | Memoria compartida entre agentes, para que todos conozcan el historial del paciente. |
| `guardrails` | Reglas de seguridad: sin datos médicos sensibles, máximo de mensajes por día y horario permitido. |
| `logging` | Qué se registra y si se muestra en el dashboard. |

## Los 4 agentes

| Agente | Modelo | Qué hace | Se activa cuando… |
|---|---|---|---|
| **Ventas** | claude-opus | Calcula la probabilidad de cierre de presupuestos y sugiere la siguiente acción. | Se crea un presupuesto o lleva 3 días sin respuesta. |
| **Soporte** | claude-haiku | Responde dudas de pacientes y agenda citas. | Llega un mensaje de WhatsApp o se usa el copiloto. |
| **Analista** | claude-opus | Genera insights y alertas para el dashboard y reportes. | Todos los días a las 8:00 AM o al pedir un reporte. |
| **Seguimiento** | claude-sonnet | Envía recordatorios, mensajes post-tratamiento y reactiva pacientes. | Se crea o completa una cita, o un paciente lleva 6 meses inactivo. |

## Cómo se orquestan

El **orquestador** recibe cada evento del CRM y lo envía al agente correcto. Después los agentes se pasan el trabajo en este orden:

```
Soporte ──▶ Seguimiento ──▶ Ventas ──▶ Analista
(agenda)    (recuerda)      (cierra)   (mide)
```

El Analista además corre en paralelo. Las acciones sensibles (enviar WhatsApp, crear citas) pasan por **aprobación humana** (`humanInTheLoop`).

## ¿Cómo se agrega o cambia un agente?

1. Agrega un objeto nuevo en `agents` con su `id`, `model`, `role`, `tools` y `triggers`.
2. Inclúyelo en `orchestration.flow` para indicar a quién le pasa el trabajo.
3. Para apagar un agente basta con poner `"enabled": false`.

No hay que tocar código: el CRM lee este archivo y ajusta el comportamiento de los agentes.
