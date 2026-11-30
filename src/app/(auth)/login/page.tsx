import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { ClearPrivateCache } from "@/components/pwa/clear-private-cache";
import { t } from "@/lib/i18n";
import { signIn } from "../actions";

export const metadata: Metadata = { title: t.auth.signIn };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <>
      <ClearPrivateCache />
      <p className="eyebrow mb-3 lg:hidden">{t.app.name}</p>
      <h1 className="mb-2 font-display text-4xl font-medium tracking-tight">Willkommen zurück</h1>
      <p className="mb-10 text-[15px] text-muted">Melde dich an, um auf deinen Kleiderschrank zuzugreifen.</p>
      <AuthForm
        action={signIn}
        next={typeof next === "string" ? next : undefined}
        submitLabel={t.auth.signIn}
        aside={{ href: "/forgot-password", label: t.auth.forgotPassword }}
        fields={[
          { name: "email", label: t.auth.email, type: "email", autoComplete: "email", required: true },
          { name: "password", label: t.auth.password, type: "password", autoComplete: "current-password", required: true },
        ]}
        footer={
          <>
            {t.auth.noAccount}{" "}
            <Link href="/register" className="text-ink underline underline-offset-4">
              {t.auth.signUp}
            </Link>
          </>
        }
      />
    </>
  );
}
