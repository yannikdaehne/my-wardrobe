import "server-only";
import { createClient } from "@/lib/supabase/server";

export type AiBudgetStatus = {
  enabled: boolean;
  limitUsd: number;
  spentUsd: number;
  remainingUsd: number;
  blocked: boolean;
};

/**
 * Prüft vor jeder kostenpflichtigen KI-Anfrage, ob das monatliche Limit erreicht
 * ist. Ist es erreicht, wird die Anfrage NICHT ausgeführt (Anforderung 24).
 */
export async function getAiBudgetStatus(): Promise<AiBudgetStatus> {
  const supabase = await createClient();
  const [{ data: settings }, { data: spent }] = await Promise.all([
    supabase.from("user_settings").select("ai_enabled, ai_monthly_limit_usd").single(),
    supabase.rpc("ai_cost_current_month"),
  ]);
  const limitUsd = Number(settings?.ai_monthly_limit_usd ?? 0);
  const spentUsd = Number(spent ?? 0);
  const enabled = Boolean(settings?.ai_enabled);
  return {
    enabled,
    limitUsd,
    spentUsd,
    remainingUsd: Math.max(limitUsd - spentUsd, 0),
    blocked: !enabled || spentUsd >= limitUsd,
  };
}

export class AiBudgetExceededError extends Error {
  constructor(public status: AiBudgetStatus) {
    super(
      status.enabled
        ? "Das monatliche KI-Kostenlimit ist erreicht. Du kannst es in den Einstellungen erhöhen."
        : "KI-Funktionen sind in den Einstellungen deaktiviert.",
    );
    this.name = "AiBudgetExceededError";
  }
}

export async function assertAiBudget(): Promise<AiBudgetStatus> {
  const status = await getAiBudgetStatus();
  if (status.blocked) throw new AiBudgetExceededError(status);
  return status;
}
