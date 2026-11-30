/**
 * Deutsche Texte (Standardsprache). Neue Sprachen werden als weitere Datei mit
 * identischer Struktur ergänzt (Typ `Dictionary`) und in ./index.ts registriert.
 */
export const de = {
  app: {
    name: "My Wardrobe",
    tagline: "Dein Kleiderschrank. Durchdacht kombiniert.",
  },
  nav: {
    overview: "Übersicht",
    home: "Home",
    wardrobe: "Kleiderschrank",
    generator: "Outfit-Generator",
    outfits: "Meine Outfits",
    outfitsShort: "Outfits",
    stylist: "KI-Stylist",
    stylistShort: "Stylist",
    shopping: "Shopping-Assistent",
    shoppingShort: "Shopping",
    wishlist: "Wunschliste",
    calendar: "Outfit-Kalender",
    trips: "Reisen und Packlisten",
    stats: "Statistiken",
    styleProfile: "Stilprofil",
    settings: "Einstellungen",
    more: "Mehr",
    addItem: "Kleidungsstück hinzufügen",
  },
  auth: {
    signIn: "Anmelden",
    signUp: "Registrieren",
    signOut: "Abmelden",
    email: "E-Mail-Adresse",
    password: "Passwort",
    displayName: "Name",
    forgotPassword: "Passwort vergessen?",
    noAccount: "Noch kein Konto?",
    haveAccount: "Bereits registriert?",
    resetPassword: "Passwort zurücksetzen",
    newPassword: "Neues Passwort",
    savePassword: "Passwort speichern",
  },
  common: {
    save: "Speichern",
    cancel: "Abbrechen",
    delete: "Löschen",
    back: "Zurück",
    loading: "Wird geladen …",
    comingSoon: "In Entwicklung",
    showAll: "Alle anzeigen",
  },
} as const;

type DeepString<T> = { [K in keyof T]: T[K] extends string ? string : DeepString<T[K]> };
export type Dictionary = DeepString<typeof de>;
