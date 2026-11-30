"use client";

import { useId, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Eingabe für Werte-Listen (Materialien, Anlässe, Tags) mit Vorschlägen. */
export function ChipInput({
  value,
  onChange,
  suggestions = [],
  placeholder,
  max = 12,
  id,
  className,
  ariaLabel,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  max?: number;
  id?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState("");
  const listId = useId();

  function add(raw: string) {
    const v = raw.trim().replace(/,$/, "").slice(0, 60);
    if (!v || value.length >= max || value.some((x) => x.toLowerCase() === v.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...value, v]);
    setDraft("");
  }

  const open = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));

  return (
    <div className={cn("rounded-sm border border-line bg-surface p-1.5 focus-within:border-ink", className)}>
      <div className="flex flex-wrap gap-1.5">
        {value.map((v) => (
          <span key={v} className="inline-flex h-7 items-center gap-1 rounded-full bg-sunken pr-1 pl-3 text-[13px] text-ink">
            {v}
            <button
              type="button"
              aria-label={`${v} entfernen`}
              onClick={() => onChange(value.filter((x) => x !== v))}
              className="flex h-5 w-5 items-center justify-center rounded-full text-muted hover:bg-line hover:text-ink"
            >
              <X aria-hidden className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          aria-label={ariaLabel}
          list={listId}
          value={draft}
          placeholder={value.length ? undefined : placeholder}
          onChange={(e) => {
            const v = e.target.value;
            if (v.endsWith(",")) add(v);
            else setDraft(v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={() => draft && add(draft)}
          className="h-7 min-w-28 flex-1 bg-transparent px-1.5 text-[14px] text-ink placeholder:text-muted/70 focus:outline-none"
        />
        <datalist id={listId}>
          {open.slice(0, 40).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
    </div>
  );
}
