import type { Metadata } from "next";
import { getLegalInfo } from "@/lib/legal";
import { MissingInfo } from "../missing-info";

export const metadata: Metadata = { title: "Impressum" };
export const dynamic = "force-dynamic";

export default function ImpressumPage() {
  const l = getLegalInfo();
  return (
    <>
      <h1 className="font-display text-4xl text-ink">Impressum</h1>
      {!l.complete && <MissingInfo />}

      <h2 className="pt-4 font-display text-2xl text-ink">Angaben gemäß § 5 DDG</h2>
      <address className="not-italic">
        {l.name ?? "–"}
        <br />
        {l.street ?? "–"}
        <br />
        {l.city ?? "–"}
        <br />
        {l.country}
      </address>

      <h2 className="pt-4 font-display text-2xl text-ink">Kontakt</h2>
      <p>
        E-Mail: {l.email ? <a href={`mailto:${l.email}`} className="text-ink underline underline-offset-4">{l.email}</a> : "–"}
        {l.phone && (
          <>
            <br />
            Telefon: {l.phone}
          </>
        )}
      </p>

      <h2 className="pt-4 font-display text-2xl text-ink">Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2>
      <p>
        {l.name ?? "–"}, Anschrift wie oben.
      </p>

      <h2 className="pt-4 font-display text-2xl text-ink">Partnerlinks</h2>
      <p>
        Einige Produktvorschläge im Shopping-Assistenten sind als „Partnerlink“ gekennzeichnet. Kaufst du über einen
        solchen Link, erhält der Anbieter dieser App ggf. eine Provision vom Händler. Für dich ändert sich der Preis nicht.
        Welche Produkte vorgeschlagen werden, richtet sich nach deinem Wunsch, deinem Stilprofil und der Verfügbarkeit –
        nicht nach der Höhe einer Provision.
      </p>

      <h2 className="pt-4 font-display text-2xl text-ink">Haftung für Inhalte und Links</h2>
      <p>
        Produktvorschläge, Preise und Verfügbarkeiten stammen aus den Angaben der Händler bzw. von deren Webseiten und
        können sich jederzeit ändern; verbindlich sind allein die Angaben im jeweiligen Shop. Für die Inhalte verlinkter
        externer Seiten sind ausschließlich deren Betreiber verantwortlich. Bei Bekanntwerden von Rechtsverletzungen
        entfernen wir entsprechende Links umgehend.
      </p>
      <p>
        Vorschläge der KI (Outfits, Stilberatung, Kaufurteile) sind unverbindliche Empfehlungen.
      </p>

      <h2 className="pt-4 font-display text-2xl text-ink">Verbraucherstreitbeilegung</h2>
      <p>Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>
    </>
  );
}
