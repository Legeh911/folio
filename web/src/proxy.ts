import { NextResponse, type NextRequest } from "next/server";

// Cheap edge check: bounce visitors without a session cookie away from app pages.
// The real check happens server-side in requireUserId().
const APP_PREFIXES = ["/home", "/welcome", "/search", "/discover", "/library", "/books", "/read", "/rooms", "/discussions", "/u", "/settings", "/invite"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!APP_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();
  const hasSession =
    req.cookies.has("authjs.session-token") || req.cookies.has("__Secure-authjs.session-token");
  if (hasSession) return NextResponse.next();
  const login = new URL("/", req.url);
  login.searchParams.set("next", pathname + req.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = { matcher: ["/((?!api|_next|favicon.ico).*)"] };
