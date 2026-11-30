import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DemoDb } from "@/lib/demo";
import { DEMO_ACCOUNTS, DEMO_ACCOUNT_COOKIE, DEMO_ROLE_COOKIE, DEMO_USERS, DEMO_USER_COOKIE, findDemoUser, isDemoAccountId, isDemoMode } from "@/lib/demo/config";
import { switchDemoVertical } from "@/lib/demo/verticals";
import { guardMutation } from "@/lib/http/requestGuard";
import { loadTenantConfig } from "@/lib/industry/server";
import { getClinicContext } from "@/lib/supabase/auth";

export const dynamic = "force-dynamic";

const notDemo = () => NextResponse.json({ error: "No encontrado" }, { status: 404 });
const bodySchema = z
  .object({ account: z.enum(DEMO_ACCOUNTS.map((a) => a.id) as [string, ...string[]]), user: z.string().max(80).optional() })
  .strict();
const cookieOpts = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 12 };
const clearOpts = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 0 };

// Solo demo: cuenta, usuario y rol actuales (para el menu de usuario). Las cookies son httpOnly.
export async function GET(request: NextRequest) {
  if (!isDemoMode()) return notDemo();
  const account = request.cookies.get(DEMO_ACCOUNT_COOKIE)?.value;
  if (!isDemoAccountId(account)) return NextResponse.json({ account: null, user: null, users: [] });
  const users = DEMO_USERS[account];
  const user = findDemoUser(account, request.cookies.get(DEMO_USER_COOKIE)?.value) ?? users.find((u) => u.role === "admin") ?? users[0];
  return NextResponse.json({ account, user, users });
}

// Solo demo: elige la cuenta demo (negocio) y el usuario con el que se entra; deja la organizacion en ese giro.
export async function POST(request: NextRequest) {
  if (!isDemoMode()) return notDemo();
  const blocked = guardMutation(request);
  if (blocked) return blocked;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo invalido" }, { status: 400 });
  }
  const body = bodySchema.safeParse(json);
  if (!body.success) return NextResponse.json({ error: "Cuerpo invalido" }, { status: 400 });

  const ctx = await getClinicContext();
  if (!ctx) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  try {
    const current = await loadTenantConfig(ctx.db, ctx.organizationId);
    if (ctx.db instanceof DemoDb && current.industry !== body.data.account) {
      switchDemoVertical(ctx.db, ctx.organizationId, body.data.account as Parameters<typeof switchDemoVertical>[2]);
    }
  } catch (error) {
    console.error("[POST /api/demo/session]", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
  const account = body.data.account as keyof typeof DEMO_USERS;
  const users = DEMO_USERS[account];
  const user = body.data.user === undefined ? users.find((u) => u.role === "admin")! : findDemoUser(account, body.data.user);
  if (!user) return NextResponse.json({ error: "Usuario desconocido" }, { status: 400 });
  const res = NextResponse.json({ account, user });
  res.cookies.set(DEMO_ACCOUNT_COOKIE, account, cookieOpts);
  res.cookies.set(DEMO_USER_COOKIE, user.id, cookieOpts);
  // El rol admin es el valor por defecto: la cookie solo existe para staff.
  if (user.role === "staff") res.cookies.set(DEMO_ROLE_COOKIE, "staff", cookieOpts);
  else res.cookies.set(DEMO_ROLE_COOKIE, "", clearOpts);
  return res;
}

// Solo demo: cerrar sesion = olvidar la cuenta elegida.
export async function DELETE(request: NextRequest) {
  if (!isDemoMode()) return notDemo();
  const blocked = request.headers.get("content-type") ? guardMutation(request) : null;
  if (blocked) return blocked;
  const res = NextResponse.json({ ok: true });
  for (const name of [DEMO_ACCOUNT_COOKIE, DEMO_USER_COOKIE, DEMO_ROLE_COOKIE]) res.cookies.set(name, "", clearOpts);
  return res;
}
