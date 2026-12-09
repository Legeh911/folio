"use server";

import { hash } from "@node-rs/argon2";
import { AuthError } from "next-auth";
import { z } from "zod";
import { db } from "../db";
import { signIn, signOut } from "../auth";
import { safeNext } from "@/lib/urls";

export type AuthState = { error?: string } | undefined;

const signUpSchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name.").max(80),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters.").max(200),
});

async function uniqueHandle(name: string) {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "").slice(0, 20) || "reader";
  for (let i = 0; ; i++) {
    const handle = i === 0 ? base : `${base}${i + 1}`;
    if (!(await db.user.findUnique({ where: { handle }, select: { id: true } }))) return handle;
  }
}

export async function signUpAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, email, password } = parsed.data;

  if (await db.user.findUnique({ where: { email }, select: { id: true } }))
    return { error: "An account with that email already exists. Try signing in." };

  await db.user.create({
    data: { name, email, handle: await uniqueHandle(name), passwordHash: await hash(password) },
  });
  // Invited visitors go straight back to their invitation; everyone else picks interests first.
  return signInAction(undefined, form, form.get("next") ? safeNext(form.get("next"), "/welcome") : "/welcome");
}

export async function signInAction(_prev: AuthState, form: FormData, redirectTo?: string): Promise<AuthState> {
  // Arguments to server actions are client-controlled — never redirect off-site.
  redirectTo = safeNext(redirectTo ?? form.get("next"));
  try {
    await signIn("credentials", {
      email: form.get("email"),
      password: form.get("password"),
      redirectTo,
    });
  } catch (e) {
    if (e instanceof AuthError) return { error: "That email and password don't match." };
    throw e; // NEXT_REDIRECT must propagate
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}
