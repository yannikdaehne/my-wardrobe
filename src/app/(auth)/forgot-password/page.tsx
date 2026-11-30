import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { t } from "@/lib/i18n";
import { requestPasswordReset } from "../actions";

export const metadata: Metadata = { title: t.auth.resetPassword };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-2 font-display text-4xl font-medium tracking-tight">{t.auth.resetPassword}</h1>
      <p className="mb-10 text-[15px] text-muted">Wir senden dir einen Link, mit dem du ein neues Passwort festlegen kannst.</p>
      <AuthForm
        action={requestPasswordReset}
        submitLabel="Link senden"
        fields={[{ name: "email", label: t.auth.email, type: "email", autoComplete: "email", required: true }]}
        footer={
          <Link href="/login" className="text-ink underline underline-offset-4">
            Zurück zur Anmeldung
          </Link>
        }
      />
    </>
  );
}
