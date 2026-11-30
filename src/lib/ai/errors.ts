export type AiErrorCode =
  | "not_configured"
  | "disabled"
  | "budget"
  | "rate_limited"
  | "refused"
  | "invalid_output"
  | "provider_error";

const MESSAGES: Record<AiErrorCode, string> = {
  not_configured: "Die KI-Funktionen sind noch nicht eingerichtet (API-Schlüssel fehlt).",
  disabled: "KI-Funktionen sind in den Einstellungen deaktiviert.",
  budget: "Das monatliche KI-Kostenlimit ist erreicht. Du kannst es in den Einstellungen erhöhen.",
  rate_limited: "Zu viele KI-Anfragen in kurzer Zeit. Bitte warte einen Moment.",
  refused: "Die KI konnte diese Anfrage nicht bearbeiten.",
  invalid_output: "Die KI-Antwort war unvollständig. Bitte versuche es erneut.",
  provider_error: "Der KI-Dienst ist gerade nicht erreichbar. Bitte versuche es später erneut.",
};

/** Kontrollierter KI-Fehler mit verständlicher, nutzertauglicher Meldung. */
export class AiError extends Error {
  constructor(
    public code: AiErrorCode,
    message: string = MESSAGES[code],
  ) {
    super(message);
    this.name = "AiError";
  }
}
