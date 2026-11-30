import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function AuthErrorPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center px-page">
      <div className="max-w-sm text-center">
        <h1 className="font-display text-3xl font-medium">Link ungültig oder abgelaufen</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Der Bestätigungslink konnte nicht verwendet werden. Bitte fordere einen neuen Link an oder melde dich erneut an.
        </p>
        <Link href="/login" className={buttonClasses("primary", "lg", "mt-8")}>
          Zur Anmeldung
        </Link>
      </div>
    </div>
  );
}
