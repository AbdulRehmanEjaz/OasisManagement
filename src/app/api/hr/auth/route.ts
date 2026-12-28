import { NextRequest, NextResponse } from "next/server";
import { hrCookieName, loginHr, logoutHr, requireHr } from "@/lib/hr/store";
import { HttpError } from "@/lib/d1-store";

export async function GET() {
  try {
    const { profile } = await requireHr();
    return NextResponse.json({ profile });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 401;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Unauthorized" }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { pin?: string };
    const { token, profile } = await loginHr(String(body.pin ?? "").trim());
    const res = NextResponse.json({ profile });
    // Session-only cookie (no maxAge/expires) so closing the browser logs out
    res.cookies.set(hrCookieName(), token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
    return res;
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Login failed" }, { status });
  }
}

export async function DELETE() {
  try {
    await logoutHr();
  } catch {}
  const res = NextResponse.json({ ok: true });
  res.cookies.set(hrCookieName(), "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
