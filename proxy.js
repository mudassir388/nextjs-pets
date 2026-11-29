import { NextResponse } from "next/server";

export function proxy(request) {
  const adminCookie = request.cookies.get("petadoption")?.value ?? "";

  if (adminCookie === process.env.SESSIONCOOKIEVALUE) {
    return NextResponse.next();
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*"],
};
