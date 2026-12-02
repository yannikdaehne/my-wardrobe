import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// /api/cron prüft selbst ein Geheimnis (CRON_SECRET) – ohne Anmeldung erreichbar
const PUBLIC_PATHS = ["/login", "/register", "/forgot-password", "/auth", "/offline", "/setup", "/api/cron", "/impressum", "/datenschutz", "/info"];

function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Aktualisiert die Supabase-Sitzung und leitet nicht angemeldete Nutzer
 * (optimistisch) zur Anmeldung um. Die verbindliche Prüfung erfolgt zusätzlich
 * serverseitig in requireUser() und über Row Level Security.
 */
export async function updateSession(request: NextRequest, requestHeaders: Headers = new Headers(request.headers)) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const { pathname } = request.nextUrl;

  if (!url || !key) {
    // Noch nicht eingerichtet → Einrichtungshinweis statt Fehlerseite
    if (pathname === "/setup") return NextResponse.next({ request: { headers: requestHeaders } });
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  // Weitergereichte Anfrage-Header (z. B. Nonce für die CSP) bleiben bei jeder Neuerzeugung erhalten
  const next = () => NextResponse.next({ request: { headers: requestHeaders } });
  let response = next();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set("cookie", request.cookies.toString());
        response = next();
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Wichtig: getClaims() direkt nach dem Erzeugen aufrufen – validiert das JWT
  // und erneuert bei Bedarf die Sitzung.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);

  // Startseite für Besucher ohne Anmeldung: öffentliche Vorstellung der App (Adresse bleibt „/“)
  if (!isAuthenticated && pathname === "/") {
    const rewrite = NextResponse.rewrite(new URL("/info", request.url), { request: { headers: requestHeaders } });
    response.cookies.getAll().forEach((c) => rewrite.cookies.set(c));
    return rewrite;
  }

  if (!isAuthenticated && !isPublicPath(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthenticated && (pathname === "/login" || pathname === "/register")) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return response;
}
