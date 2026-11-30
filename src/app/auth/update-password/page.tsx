import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { updatePassword } from "@/app/(auth)/actions";

export const metadata: Metadata = { title: t.auth.newPassword };

export default async function UpdatePasswordPage() {
  // Erreichbar nur mit gültiger (Wiederherstellungs-)Sitzung
  if (!(await getCurrentUser())) redirect("/login");
  return (
    <div className="flex min-h-dvh items-center justify-center px-page">
      <div className="w-full max-w-sm">
        <h1 className="mb-2 font-display text-4xl font-medium tracking-tight">{t.auth.newPassword}</h1>
        <p className="mb-10 text-[15px] text-muted">Wähle ein neues Passwort mit mindestens 10 Zeichen.</p>
        <AuthForm
          action={updatePassword}
          submitLabel={t.auth.savePassword}
          fields={[{ name: "password", label: t.auth.newPassword, type: "password", autoComplete: "new-password", required: true }]}
        />
      </div>
    </div>
  );
}
