"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = {
  error?: string;
  message?: string;
  fieldErrors?: Partial<Record<"email" | "password" | "displayName", string>>;
  /** Eingaben (ohne Passwort), damit das Formular nach einem Fehler nicht leer ist */
  values?: { email?: string; displayName?: string };
};

function keepValues(formData: FormData): AuthFormState["values"] {
  const str = (k: string) => (typeof formData.get(k) === "string" ? String(formData.get(k)).slice(0, 254) : undefined);
  return { email: str("email"), displayName: str("displayName") };
}

const emailSchema = z.email({ error: "Bitte eine gültige E-Mail-Adresse eingeben." }).max(254);
const passwordSchema = z
  .string()
  .min(10, { error: "Das Passwort muss mindestens 10 Zeichen lang sein." })
  .max(128, { error: "Das Passwort ist zu lang." });

/** Erlaubt nur interne, relative Weiterleitungsziele (Schutz vor Open Redirects). */
function safeNext(value: FormDataEntryValue | null): string {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "/";
}

async function siteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

/** Übersetzt Supabase-Fehler in verständliche Meldungen, ohne Interna preiszugeben. */
function authErrorMessage(code: string | undefined, fallback: string) {
  switch (code) {
    case "invalid_credentials":
      return "E-Mail-Adresse oder Passwort ist nicht korrekt.";
    case "email_not_confirmed":
      return "Bitte bestätige zuerst deine E-Mail-Adresse über den Link in der Bestätigungs-E-Mail.";
    case "user_already_exists":
    case "email_exists":
      return "Für diese E-Mail-Adresse existiert bereits ein Konto.";
    case "weak_password":
      return "Das Passwort ist zu schwach. Bitte wähle ein längeres, schwerer zu erratendes Passwort.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Zu viele Versuche. Bitte warte einen Moment und versuche es erneut.";
    default:
      return fallback;
  }
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({ email: emailSchema, password: z.string().min(1, { error: "Bitte Passwort eingeben." }) })
    .safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) {
    const f = z.flattenError(parsed.error).fieldErrors;
    return { values: keepValues(formData), fieldErrors: { email: f.email?.[0], password: f.password?.[0] } };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { values: keepValues(formData), error: authErrorMessage(error.code, "Die Anmeldung ist fehlgeschlagen.") };

  redirect(safeNext(formData.get("next")));
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({
      displayName: z.string().trim().max(100).optional(),
      email: emailSchema,
      password: passwordSchema,
    })
    .safeParse({
      displayName: formData.get("displayName") || undefined,
      email: formData.get("email"),
      password: formData.get("password"),
    });
  if (!parsed.success) {
    const f = z.flattenError(parsed.error).fieldErrors;
    return {
      values: keepValues(formData),
      fieldErrors: { email: f.email?.[0], password: f.password?.[0], displayName: f.displayName?.[0] },
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName ?? "" },
      emailRedirectTo: `${await siteOrigin()}/auth/confirm`,
    },
  });
  if (error) return { values: keepValues(formData), error: authErrorMessage(error.code, "Die Registrierung ist fehlgeschlagen.") };

  // Mit aktivierter E-Mail-Bestätigung gibt es noch keine Sitzung.
  if (!data.session) {
    return {
      message:
        "Fast geschafft: Wir haben dir eine E-Mail mit einem Bestätigungslink geschickt. Nach der Bestätigung kannst du dich anmelden.",
    };
  }
  redirect("/");
}

export async function requestPasswordReset(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { values: keepValues(formData), fieldErrors: { email: parsed.error.issues[0]?.message } };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${await siteOrigin()}/auth/confirm?next=/auth/update-password`,
  });
  if (error && error.code?.startsWith("over_")) {
    return { error: authErrorMessage(error.code, "") };
  }
  // Bewusst immer dieselbe Antwort: verrät nicht, ob ein Konto existiert.
  return { message: "Falls ein Konto mit dieser Adresse existiert, haben wir dir einen Link zum Zurücksetzen geschickt." };
}

export async function updatePassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = passwordSchema.safeParse(formData.get("password"));
  if (!parsed.success) return { fieldErrors: { password: parsed.error.issues[0]?.message } };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { error: authErrorMessage(error.code, "Das Passwort konnte nicht geändert werden.") };
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
