import type { Metadata } from "next";
import { getLegalInfo } from "@/lib/legal";
import { MissingInfo } from "../missing-info";

export const metadata: Metadata = { title: "Datenschutz" };
export const dynamic = "force-dynamic";

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="pt-6 font-display text-2xl text-ink">{children}</h2>;
}

function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="pt-2 font-medium text-ink">{children}</h3>;
}

/**
 * Datenschutzerklärung. Inhalt entspricht den tatsächlichen Datenflüssen der App (siehe docs/SECURITY.md).
 * Bei neuen Diensten oder Datenflüssen hier ergänzen.
 */
export default function DatenschutzPage() {
  const l = getLegalInfo();
  return (
    <>
      <h1 className="font-display text-4xl text-ink">Datenschutzerklärung</h1>
      <p className="text-sm text-muted">Stand: Dezember 2026</p>
      {!l.complete && <MissingInfo />}

      <H2>1. Verantwortlicher</H2>
      <p>
        {l.name ?? "–"}, {l.street ?? "–"}, {l.city ?? "–"}, {l.country}
        <br />
        E-Mail: {l.email ? <a href={`mailto:${l.email}`} className="text-ink underline underline-offset-4">{l.email}</a> : "–"}
      </p>

      <H2>2. Überblick</H2>
      <p>
        My Wardrobe ist ein persönlicher digitaler Kleiderschrank mit KI-Stylist. Wir verarbeiten nur die Daten, die für
        die Funktionen nötig sind, die du nutzt. Es gibt keine Werbe- oder Analyse-Tracker und keine Weitergabe deiner
        Daten zu Werbezwecken.
      </p>

      <H2>3. Welche Daten wir verarbeiten</H2>
      <H3>Konto</H3>
      <p>
        E-Mail-Adresse, Passwort (nur als sicherer Hash beim Anmeldedienst gespeichert), Anzeigename und Zeitpunkte der
        Anmeldung. Rechtsgrundlage: Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO).
      </p>
      <H3>Inhalte, die du anlegst</H3>
      <p>
        Kleidungsstücke mit Fotos und Angaben (z. B. Marke, Farbe, Größe, Preis), Outfits, Tragehistorie, Kalender,
        Reisen und Packlisten, Wunschliste, Budgets sowie Gespräche mit dem KI-Stylisten. Rechtsgrundlage: Art. 6 Abs. 1
        lit. b DSGVO.
      </p>
      <H3>Stilprofil und persönliches Profil (freiwillig)</H3>
      <p>
        Stilrichtungen, Farben, Marken, Maße und Größen sowie – nur wenn du sie angibst – Geburtsjahr, Körperbau, Beruf,
        Dresscode, Hobbys, Preisniveau und das Aussehen des KI-Models in Bildern (z. B. Hautton, Haarfarbe). Alle Angaben
        sind freiwillig und jederzeit im Stilprofil änderbar oder löschbar. Für die Angabe des Hauttons, aus der sich
        Rückschlüsse auf die Herkunft ergeben könnten, ist deine ausdrückliche Einwilligung die Grundlage (Art. 9 Abs. 2
        lit. a DSGVO), die du durch Löschen der Angabe jederzeit widerrufen kannst. An KI-Dienste geht statt des
        Geburtsjahrs nur die Altersgruppe (Jahrzehnt).
      </p>
      <H3>Standort (freiwillig)</H3>
      <p>
        Für wettergerechte Vorschläge kannst du einen Heimatort angeben oder den Gerätestandort freigeben (standardmäßig
        aus). Gespeichert werden Ortsname, auf etwa 1 km gerundete Koordinaten und die Zeitzone. Rechtsgrundlage: Art. 6
        Abs. 1 lit. a und b DSGVO.
      </p>
      <H3>Technische Daten</H3>
      <p>
        Beim Aufruf verarbeitet unser Hosting-Anbieter technisch notwendige Daten (IP-Adresse, Zeitpunkt, aufgerufene
        Seite, Browser-Kennung) in Server-Protokollen. Außerdem protokollieren wir jede KI-Anfrage mit Funktion, Modell,
        Tokenzahl, geschätzten Kosten und Status, um Kostenlimits durchzusetzen und Missbrauch zu verhindern.
        Rechtsgrundlage: berechtigtes Interesse an einem sicheren, stabilen Betrieb (Art. 6 Abs. 1 lit. f DSGVO).
      </p>

      <H2>4. Cookies und Speicher im Browser</H2>
      <p>
        Wir setzen nur technisch notwendige Cookies für die Anmeldung (Sitzung). Im Browser gespeichert werden außerdem
        die Darstellung (hell/dunkel) und – bei installierter App – zwischengespeicherte Seiten für die Offline-Nutzung;
        dieser Zwischenspeicher wird beim Abmelden geleert. Eine Einwilligung ist dafür nicht erforderlich (§ 25 Abs. 2
        TDDDG).
      </p>

      <H2>5. Empfänger und Dienstleister</H2>
      <p>
        Wir setzen folgende Dienstleister ein, die Daten in unserem Auftrag verarbeiten (Art. 28 DSGVO). Soweit Daten in
        die USA übermittelt werden, geschieht das auf Grundlage des EU-US Data Privacy Framework, soweit der Anbieter
        zertifiziert ist, und im Übrigen auf Grundlage von EU-Standardvertragsklauseln.
      </p>
      <H3>Supabase (Datenbank, Anmeldung, Bildspeicher)</H3>
      <p>
        Supabase Inc., USA; Speicherort der Daten: EU (Irland, Region eu-west-1). Hier liegen dein Konto und alle Inhalte. Fotos
        liegen in einem privaten Speicher und sind nur über kurzlebige, signierte Links abrufbar.
      </p>
      <H3>Vercel (Hosting)</H3>
      <p>Vercel Inc., USA; die Anwendung läuft in der Region Dublin (Irland). Verarbeitet werden die technischen Daten aus Abschnitt 3.</p>
      <H3>Anthropic (KI-Funktionen)</H3>
      <p>
        Anthropic PBC, USA. Nur wenn du eine KI-Funktion nutzt (z. B. Foto-Erkennung, Outfit-Vorschläge, KI-Stylist,
        Shopping-Assistent), werden die dafür nötigen Inhalte übermittelt: Fotos und Beschreibungen deiner
        Kleidungsstücke, Angaben aus dem Stilprofil, dein Wunsch bzw. deine Nachricht und ggf. Inhalte von Produktseiten.
        Für Produktsuchen nutzt der Dienst eine Websuche; dabei wird als Standort nur „Deutschland“ übermittelt. KI-Funktionen
        lassen sich in den Einstellungen abschalten.
      </p>
      <H3>Google Gemini (Bilder am KI-Model, einheitliche Produktfotos)</H3>
      <p>
        Google LLC, USA bzw. Google Ireland Ltd. Nur wenn du ein Bild erzeugen lässt, werden die Fotos der beteiligten
        Kleidungsstücke bzw. Produkte und die gewählten Angaben zum Aussehen des Models übermittelt.
      </p>
      <H3>Open-Meteo (Wetter)</H3>
      <p>
        Open-Meteo, Österreich. Unser Server fragt das Wetter für deinen Ort ab (Suchbegriff bzw. auf etwa 1 km gerundete
        Koordinaten); deine IP-Adresse wird dabei nicht übermittelt.
      </p>
      <H3>IMG.LY (Hintergrundentfernung)</H3>
      <p>
        Das Freistellen von Fotos geschieht direkt in deinem Browser; das Foto verlässt dein Gerät dafür nicht. Dein
        Browser lädt dazu einmalig ein Rechenmodell vom Server staticimgly.com (IMG.LY GmbH); dabei wird deine IP-Adresse
        übermittelt.
      </p>
      <H3>Online-Shops</H3>
      <p>
        Wenn du einen Produktlink importierst oder prüfen lässt bzw. Produktvorschläge geprüft werden, ruft unser Server
        die öffentliche Produktseite ab. Dabei werden keine Daten über dich an den Shop übermittelt.
      </p>

      <H2>6. Partnerlinks</H2>
      <p>
        Mit „Partnerlink“ gekennzeichnete Links führen über ein Partnernetzwerk (z. B. Awin) zum Händler. Erst wenn du
        einen solchen Link anklickst, verarbeiten das Netzwerk und der Händler in eigener Verantwortung Daten zu diesem
        Klick (z. B. IP-Adresse, Zeitpunkt, ggf. Cookies), um eine Provision zuordnen zu können. Wir erhalten dabei keine
        Daten über dich, sondern nur eine Abrechnung ohne Personenbezug. Informationen dazu findest du in den
        Datenschutzhinweisen des Netzwerks und des Händlers. Die angezeigten Produktdaten (Name, Preis, Größen) stammen aus
        Produktlisten der Händler und enthalten keine Daten über dich.
      </p>

      <H2>7. Speicherdauer</H2>
      <p>
        Deine Daten speichern wir, solange dein Konto besteht. Zwischendateien (z. B. Fotos eines abgebrochenen Imports,
        vorläufige KI-Bilder) löschen wir automatisch nach 24 Stunden, Bilder aus dem Shopping-Assistenten nach 8 Tagen.
        Löschst du dein Konto, werden alle Inhalte, Fotos und Protokolle zu deinem Konto gelöscht.
      </p>

      <H2>8. Deine Rechte</H2>
      <p>
        Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der
        Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch gegen Verarbeitungen auf Grundlage
        berechtigter Interessen (Art. 21). Eine Einwilligung kannst du jederzeit mit Wirkung für die Zukunft widerrufen.
        Einen vollständigen Export deiner Daten und die Löschung deines Kontos findest du in den Einstellungen; für alles
        Weitere genügt eine E-Mail an die oben genannte Adresse.
      </p>
      <p>
        Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, insbesondere in dem Bundesland bzw.
        Mitgliedstaat deines Wohnorts.
      </p>

      <H2>9. Pflicht zur Bereitstellung, automatisierte Entscheidungen</H2>
      <p>
        Für die Nutzung brauchst du nur eine E-Mail-Adresse und ein Passwort; alle weiteren Angaben sind freiwillig. Die
        KI-Vorschläge sind unverbindliche Empfehlungen; es finden keine automatisierten Entscheidungen mit rechtlicher
        Wirkung im Sinne von Art. 22 DSGVO statt.
      </p>
    </>
  );
}
