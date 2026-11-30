import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { t } from "@/lib/i18n";
import { signUp } from "../actions";

export const metadata: Metadata = { title: t.auth.signUp };

export default function RegisterPage() {
  return (
    <>
      <p className="eyebrow mb-3 lg:hidden">{t.app.name}</p>
      <h1 className="mb-2 font-display text-4xl font-medium tracking-tight">Konto erstellen</h1>
      <p className="mb-10 text-[15px] text-muted">Deine Daten sind privat und nur für dich sichtbar.</p>
      <AuthForm
        action={signUp}
        submitLabel={t.auth.signUp}
        fields={[
          { name: "displayName", label: `${t.auth.displayName} (optional)`, type: "text", autoComplete: "given-name" },
          { name: "email", label: t.auth.email, type: "email", autoComplete: "email", required: true },
          {
            name: "password",
            label: t.auth.password,
            type: "password",
            autoComplete: "new-password",
            required: true,
            hint: "Mindestens 10 Zeichen.",
          },
        ]}
        footer={
          <>
            {t.auth.haveAccount}{" "}
            <Link href="/login" className="text-ink underline underline-offset-4">
              {t.auth.signIn}
            </Link>
          </>
        }
      />
    </>
  );
}
