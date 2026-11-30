import {
  CalendarDays,
  ChartNoAxesColumn,
  Heart,
  House,
  type LucideIcon,
  Luggage,
  MessageCircle,
  Settings,
  Shirt,
  ShoppingBag,
  Sparkles,
  SwatchBook,
  UserRound,
  Layers,
} from "lucide-react";
import { t } from "@/lib/i18n";

/** Aktuelle Entwicklungsphase. Bereiche späterer Phasen werden gekennzeichnet. */
export const CURRENT_PHASE = 5;

/** Bereiche der aktuellen Phase, die noch nicht umgesetzt sind (ehrlich als „bald“ markiert). */
export const PENDING_IN_CURRENT_PHASE = new Set<string>();

export function isAvailable(item: { phase: number; href?: string }) {
  return item.phase <= CURRENT_PHASE && !(item.href && PENDING_IN_CURRENT_PHASE.has(item.href));
}

export type NavItem = {
  href: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  /** Entwicklungsphase, in der der Bereich funktionsfähig wird (für ehrliche Kennzeichnung). */
  phase: number;
};

export const desktopNav: NavItem[] = [
  { href: "/", label: t.nav.overview, icon: House, phase: 1 },
  { href: "/wardrobe", label: t.nav.wardrobe, icon: Shirt, phase: 2 },
  { href: "/generator", label: t.nav.generator, icon: Sparkles, phase: 3 },
  { href: "/outfits", label: t.nav.outfits, icon: Layers, phase: 3 },
  { href: "/stylist", label: t.nav.stylist, icon: MessageCircle, phase: 3 },
  { href: "/shopping", label: t.nav.shopping, icon: ShoppingBag, phase: 4 },
  { href: "/wishlist", label: t.nav.wishlist, icon: Heart, phase: 4 },
  { href: "/calendar", label: t.nav.calendar, icon: CalendarDays, phase: 5 },
  { href: "/trips", label: t.nav.trips, icon: Luggage, phase: 5 },
  { href: "/stats", label: t.nav.stats, icon: ChartNoAxesColumn, phase: 5 },
  { href: "/style-profile", label: t.nav.styleProfile, icon: SwatchBook, phase: 3 },
  { href: "/settings", label: t.nav.settings, icon: Settings, phase: 1 },
];

export const mobileNav: NavItem[] = [
  { href: "/", label: t.nav.home, icon: House, phase: 1 },
  { href: "/wardrobe", label: t.nav.wardrobe, shortLabel: "Schrank", icon: Shirt, phase: 2 },
  { href: "/outfits", label: t.nav.outfitsShort, icon: Layers, phase: 3 },
  { href: "/shopping", label: t.nav.shoppingShort, icon: ShoppingBag, phase: 4 },
  { href: "/stylist", label: t.nav.stylistShort, icon: MessageCircle, phase: 3 },
];

/** Bereiche, die mobil über „Mehr“ (Profil-Menü) erreichbar sind. */
export const mobileMoreNav: NavItem[] = desktopNav.filter(
  (item) => !mobileNav.some((m) => m.href === item.href),
);

export const profileIcon = UserRound;

export function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
