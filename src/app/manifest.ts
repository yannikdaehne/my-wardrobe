import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "My Wardrobe",
    short_name: "Wardrobe",
    description: "Dein digitaler Kleiderschrank mit persönlichem KI-Stylisten.",
    lang: "de",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f3ed",
    theme_color: "#f6f3ed",
    categories: ["lifestyle", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Kleidungsstück hinzufügen", url: "/wardrobe/new" },
      { name: "KI-Stylist", url: "/stylist" },
    ],
  };
}
