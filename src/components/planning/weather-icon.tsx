import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, Sun } from "lucide-react";
import { weatherKind, weatherLabel } from "@/lib/weather/weather";
import { cn } from "@/lib/utils";

const ICONS = { clear: Sun, cloudy: Cloud, fog: CloudFog, rain: CloudRain, snow: CloudSnow, storm: CloudLightning } as const;

export function WeatherIcon({ code, className }: { code: number; className?: string }) {
  const Icon = ICONS[weatherKind(code)];
  return <Icon aria-label={weatherLabel(code)} className={cn("h-5 w-5 text-taupe", className)} strokeWidth={1.25} />;
}
