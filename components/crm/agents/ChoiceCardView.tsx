"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { fillTemplate, type ChoiceCard, type ChoiceOption } from "@/lib/agents/chatCards";
import { cn } from "@/lib/utils";

const CUSTOM_ID = "__custom__";

// Lista para elegir dentro del chat. Al confirmar queda de solo lectura y se envia el mensaje de seguimiento.
export function ChoiceCardView({ card, disabled, onConfirm }: { card: ChoiceCard; disabled: boolean; onConfirm: (text: string) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [resolved, setResolved] = useState(false);
  const multi = card.multi === true;
  const [custom, setCustom] = useState("");
  // Comillas fuera: el texto libre se inserta dentro de una plantilla que ya las usa.
  const isPercent = card.customInput?.kind === "percent";
  const customText = isPercent ? (custom ? `${custom}%` : "") : custom.replace(/"/g, "").trim();
  const customOn = picked.includes(CUSTOM_ID);

  const toggle = (id: string) => {
    if (resolved) return;
    setPicked((cur) => (multi ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : [id]));
  };
  const chosen: ChoiceOption[] = [
    ...card.options.filter((o) => picked.includes(o.id)),
    ...(customOn && customText ? [{ id: customText, label: customText }] : []),
  ];

  return (
    <fieldset
      data-testid="choice-card"
      data-resolved={resolved}
      disabled={resolved || disabled}
      className="mt-2 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-3"
    >
      <legend className="px-1 text-xs font-bold text-[var(--text-primary)]">{card.prompt}</legend>
      <div className="mt-1 space-y-1.5">
        {card.options.map((o) => {
          const on = picked.includes(o.id);
          return (
            <label
              key={o.id}
              data-testid="choice-option"
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-1.5 text-sm transition-colors focus-within:ring-2 focus-within:ring-[var(--brand-accent)]",
                on ? "border-[var(--brand-accent)] bg-[var(--brand-accent)]/10" : "border-[var(--border-default)] hover:bg-[var(--bg-card-hover)]",
                resolved && !on && "opacity-50",
              )}
            >
              <input
                type={multi ? "checkbox" : "radio"}
                name={card.id}
                checked={on}
                onChange={() => toggle(o.id)}
                className="h-4 w-4 shrink-0 accent-[var(--brand-accent)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-[var(--text-primary)]">{o.label}</span>
                {o.detail && <span className="block text-xs text-[var(--text-secondary)]">{o.detail}</span>}
              </span>
              {resolved && on && <Check className="h-4 w-4 shrink-0 text-[var(--brand-accent)]" aria-hidden />}
            </label>
          );
        })}
        {card.customInput && (
          <label
            data-testid="choice-custom"
            className={cn(
              "flex min-h-11 cursor-text items-center gap-3 rounded-xl border px-3 py-1.5 text-sm transition-colors focus-within:ring-2 focus-within:ring-[var(--brand-accent)]",
              customOn ? "border-[var(--brand-accent)] bg-[var(--brand-accent)]/10" : "border-[var(--border-default)] hover:bg-[var(--bg-card-hover)]",
              resolved && !customOn && "opacity-50",
            )}
          >
            <input
              type={multi ? "checkbox" : "radio"}
              name={card.id}
              checked={customOn}
              onChange={() => toggle(CUSTOM_ID)}
              aria-label={card.customInput.placeholder}
              className="h-4 w-4 shrink-0 accent-[var(--brand-accent)]"
            />
            <input
              type="text"
              inputMode={isPercent ? "numeric" : undefined}
              data-testid="choice-custom-input"
              value={custom}
              maxLength={isPercent ? 3 : 300}
              readOnly={resolved}
              placeholder={card.customInput.placeholder}
              onFocus={() => !customOn && toggle(CUSTOM_ID)}
              onChange={(e) => {
                const v = isPercent ? e.target.value.replace(/\D/g, "") : e.target.value;
                setCustom(isPercent && Number(v) > 100 ? "100" : v);
                if (!customOn) toggle(CUSTOM_ID);
              }}
              className="min-w-0 flex-1 bg-transparent font-semibold text-[var(--text-primary)] outline-none placeholder:font-normal placeholder:text-[var(--text-secondary)]"
            />
            {resolved && customOn && <Check className="h-4 w-4 shrink-0 text-[var(--brand-accent)]" aria-hidden />}
          </label>
        )}
      </div>
      {!resolved && (
        <button
          type="button"
          data-testid="choice-confirm"
          disabled={chosen.length === 0 || disabled}
          onClick={() => {
            setResolved(true);
            onConfirm(fillTemplate(card.replyTemplate, chosen));
          }}
          className="mt-3 min-h-11 rounded-xl bg-[var(--brand-accent)] px-5 text-xs font-bold text-white transition-opacity disabled:opacity-50"
        >
          {card.confirmLabel ?? "Confirmar"}
        </button>
      )}
    </fieldset>
  );
}
