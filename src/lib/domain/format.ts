const currencyFormatters = new Map<string, Intl.NumberFormat>();

export function formatCurrency(value: number | null | undefined, currency = "EUR", locale = "de-DE") {
  if (value == null) return "—";
  const key = `${locale}:${currency}`;
  let f = currencyFormatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { style: "currency", currency });
    currencyFormatters.set(key, f);
  }
  return f.format(value);
}

export function formatDate(value: string | Date | null | undefined, locale = "de-DE") {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(d);
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 5) return "Gute Nacht";
  if (h < 11) return "Guten Morgen";
  if (h < 18) return "Guten Tag";
  return "Guten Abend";
}
