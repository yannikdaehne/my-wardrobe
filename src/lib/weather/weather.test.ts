import { describe, expect, it } from "vitest";
import { dressHint, dressTemperature, isWet, seasonOf, weatherKind, weatherLabel, type DayWeather } from "./weather";

const d = (extra: Partial<DayWeather> = {}): DayWeather => ({ date: "2026-12-01", tempMin: 2, tempMax: 8, feelsMin: -1, feelsMax: 5, precipProbability: 20, precipitationMm: 0, windMaxKmh: 15, code: 3, ...extra });

describe("Wetter", () => {
  it("übersetzt Wettercodes", () => {
    expect(weatherLabel(63)).toBe("Regen");
    expect(weatherKind(73)).toBe("snow");
    expect(weatherKind(2)).toBe("cloudy");
    expect(weatherLabel(1234)).toBe("Wetter");
  });
  it("nutzt die gefühlte Temperatur für die Kleiderwahl", () => {
    expect(dressTemperature(d())).toBe(2);
    expect(dressTemperature(d({ feelsMin: null, feelsMax: null }))).toBe(5);
  });
  it("erkennt nasses Wetter", () => {
    expect(isWet(d())).toBe(false);
    expect(isWet(d({ precipProbability: 60 }))).toBe(true);
    expect(isWet(d({ code: 61, precipProbability: null }))).toBe(true);
  });
  it("leitet Jahreszeit und Kleidungshinweis ab", () => {
    expect(seasonOf("2026-12-01")).toBe("winter");
    expect(seasonOf("2026-04-10")).toBe("spring");
    expect(dressHint(d({ precipProbability: 70, windMaxKmh: 45 }))).toBe("Warme Jacke oder Mantel · wasserfeste Schuhe/Jacke · windfeste Oberschicht");
  });
});
