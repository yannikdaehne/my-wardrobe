"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { AuthFormState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";

type Field = {
  name: "email" | "password" | "displayName";
  label: string;
  type: string;
  autoComplete: string;
  required?: boolean;
  hint?: string;
};

export function AuthForm({
  action,
  fields,
  submitLabel,
  next,
  footer,
  aside,
}: {
  action: (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  fields: Field[];
  submitLabel: string;
  next?: string;
  footer?: React.ReactNode;
  aside?: { href: string; label: string };
}) {
  const [state, formAction, pending] = useActionState(action, {});

  if (state.message) {
    return (
      <div role="status" className="rounded-sm border border-line bg-surface p-5 text-[15px] leading-relaxed text-ink-soft">
        {state.message}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {fields.map((f) => (
        <div key={f.name}>
          <div className="flex items-baseline justify-between">
            <Label htmlFor={f.name}>{f.label}</Label>
            {f.name === "password" && aside && (
              <Link href={aside.href} className="text-xs text-muted underline-offset-4 hover:text-ink hover:underline">
                {aside.label}
              </Link>
            )}
          </div>
          <Input
            // key erzwingt die Übernahme des defaultValue nach jeder Antwort
            key={f.name === "password" ? undefined : `${f.name}:${state.values?.[f.name] ?? ""}`}
            defaultValue={f.name === "password" ? undefined : state.values?.[f.name]}
            id={f.name}
            name={f.name}
            type={f.type}
            autoComplete={f.autoComplete}
            required={f.required}
            aria-invalid={Boolean(state.fieldErrors?.[f.name]) || undefined}
            aria-describedby={f.hint ? `${f.name}-hint` : undefined}
          />
          {f.hint && !state.fieldErrors?.[f.name] && (
            <p id={`${f.name}-hint`} className="mt-1.5 text-xs text-muted">
              {f.hint}
            </p>
          )}
          <FieldError>{state.fieldErrors?.[f.name]}</FieldError>
        </div>
      ))}

      {state.error && (
        <p role="alert" className="rounded-sm border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Bitte warten …" : submitLabel}
      </Button>
      {footer && <div className="pt-2 text-center text-sm text-muted">{footer}</div>}
    </form>
  );
}
