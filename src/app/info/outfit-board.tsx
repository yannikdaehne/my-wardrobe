"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

type Tile = { src: string; alt: string; cls: string };
type Look = { label: string; title: string; text: string; weather: string; tiles: Tile[] };

const BIG = "col-span-2 row-span-2";
const LOOKS: Record<"women" | "men", Look> = {
  women: {
    label: "Damen",
    title: "Strickkleid für kühle Tage",
    text: "Midikleid, Stiefeletten und Trenchcoat – kombiniert aus dem, was schon im Schrank hängt.",
    weather: "Bewölkt · Trench passt",
    tiles: [
      { src: "/landing/w-dress.jpg", alt: "Strickkleid in Oliv", cls: BIG },
      { src: "/landing/w-boots.jpg", alt: "Schwarze Stiefeletten mit Blockabsatz", cls: "aspect-square" },
      { src: "/landing/w-bag.jpg", alt: "Umhängetasche aus Leder in Cognac", cls: "aspect-square" },
      { src: "/landing/w-trench.jpg", alt: "Beiger Trenchcoat", cls: "aspect-[4/3]" },
      { src: "/landing/w-scarf.jpg", alt: "Wollschal in Camel", cls: "aspect-[4/3]" },
      { src: "/landing/w-belt.jpg", alt: "Schmaler schwarzer Ledergürtel", cls: "aspect-[4/3]" },
    ],
  },
  men: {
    label: "Herren",
    title: "Klassisch für kühle Tage",
    text: "Mantel, Strick und Chino – kombiniert aus dem, was schon im Schrank hängt.",
    weather: "Bewölkt · Mantel passt",
    tiles: [
      { src: "/landing/coat.jpg", alt: "Mantel aus Wolle in Camel", cls: BIG },
      { src: "/landing/knit.jpg", alt: "Zopfstrickpullover in Creme", cls: "aspect-square" },
      { src: "/landing/boots.jpg", alt: "Chelsea Boots aus Wildleder", cls: "aspect-square" },
      { src: "/landing/chinos.jpg", alt: "Chino in Navy", cls: "aspect-[4/3]" },
      { src: "/landing/belt.jpg", alt: "Ledergürtel in Cognac", cls: "aspect-[4/3]" },
      { src: "/landing/shirt.jpg", alt: "Weißes Oxfordhemd", cls: "aspect-[4/3]" },
    ],
  },
};

/** Beispiel-Outfit als Board, umschaltbar Damen/Herren (Bilder KI-erzeugt, keine echten Produkte oder Nutzerdaten). */
export function OutfitBoard() {
  const [look, setLook] = useState<"women" | "men">("women");
  const l = LOOKS[look];
  return (
    <figure className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="rounded-(--radius-card) border border-line bg-surface p-5 shadow-[0_30px_60px_-40px_rgb(0_0_0/0.35)]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <span className="eyebrow">Outfit · Herbst</span>
          <div role="radiogroup" aria-label="Beispiel-Outfit" className="flex rounded-full border border-line p-0.5 text-xs">
            {(["women", "men"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={look === k}
                onClick={() => setLook(k)}
                className={cn("rounded-full px-3 py-1 transition-colors", look === k ? "bg-ink text-on-ink" : "text-muted hover:text-ink")}
              >
                {LOOKS[k].label}
              </button>
            ))}
          </div>
        </div>
        {/* Beide Outfits sind geladen (das andere nur ausgeblendet) – Umschalten ohne leere Kacheln */}
        {(["women", "men"] as const).map((k) => (
          <div key={k} className={k === look ? undefined : "hidden"} aria-hidden={k !== look}>
            <div className="grid grid-cols-3 gap-3">
              {LOOKS[k].tiles.map((b, i) => (
                <div key={b.src} className={`${b.cls} relative overflow-hidden rounded-sm border border-line bg-sunken`}>
                  <Image
                    src={b.src}
                    alt={b.alt}
                    fill
                    priority={i === 0 && k === "women"}
                    loading={i === 0 && k === "women" ? undefined : "eager"}
                    sizes={i === 0 ? "(min-width: 1024px) 30vw, 60vw" : "(min-width: 1024px) 15vw, 30vw"}
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
            <div className="mt-5">
              <span className="block font-display text-xl text-ink">{LOOKS[k].title}</span>
              <span className="mt-1 block text-sm text-muted">{LOOKS[k].text}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="absolute -bottom-6 -left-6 hidden w-40 rounded-(--radius-card) border border-line bg-canvas p-3 sm:block">
        <span className="eyebrow">Wetter heute</span>
        <span className="mt-2 block font-display text-3xl text-ink">12°</span>
        <span className="mt-1 block text-xs text-muted">{l.weather}</span>
      </div>
    </figure>
  );
}
