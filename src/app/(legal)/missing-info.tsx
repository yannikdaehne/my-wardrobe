/** Deutlicher Hinweis, solange die Anbieterangaben fehlen (keine erfundenen Daten). */
export function MissingInfo() {
  return (
    <p role="alert" className="rounded-(--radius-card) border border-line-strong bg-sunken px-4 py-3 text-sm text-ink">
      Die Anbieterangaben sind noch nicht hinterlegt (LEGAL_NAME, LEGAL_STREET, LEGAL_CITY, LEGAL_EMAIL).
    </p>
  );
}
