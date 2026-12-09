"use client";

import { useActionState, useState } from "react";
import { signInAction, signUpAction, type AuthState } from "@/server/actions/auth";

const input =
  "w-full rounded bg-light-surface-container-low border-none px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary";
const label = "font-label text-label-sm text-light-on-surface";
const submit =
  "w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-150 disabled:opacity-60";

function Field(props: { id: string; label: string; name: string; type: string; placeholder: string; autoComplete: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={props.id} className={label}>{props.label}</label>
      <input id={props.id} name={props.name} type={props.type} placeholder={props.placeholder} autoComplete={props.autoComplete} required className={input} />
    </div>
  );
}

export function AuthCard({ initialMode = "signup", next }: { initialMode?: "signup" | "signin"; next?: string }) {
  const [mode, setMode] = useState(initialMode);
  const [signUpState, signUp, signingUp] = useActionState<AuthState, FormData>(signUpAction, undefined);
  const [signInState, signIn, signingIn] = useActionState<AuthState, FormData>(
    (s, f) => signInAction(s, f),
    undefined,
  );

  const tab = (m: typeof mode, text: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => setMode(m)}
      className={
        mode === m
          ? "py-2 rounded bg-light-surface-container-lowest text-light-on-surface font-label text-label-md shadow-sm"
          : "py-2 rounded text-light-on-surface-variant hover:text-light-on-surface font-label text-label-md"
      }
    >
      {text}
    </button>
  );
  const error = mode === "signup" ? signUpState?.error : signInState?.error;

  return (
    <div id="auth" className="lg:col-span-5 bg-light-surface-container-lowest rounded-md p-6 flex flex-col gap-5 shadow-sm">
      <div className="grid grid-cols-2 gap-1 bg-light-surface-container-low p-1 rounded" role="tablist" aria-label="Account access">
        {tab("signup", "Create account")}
        {tab("signin", "Sign in")}
      </div>

      {error && (
        <p role="alert" className="rounded bg-light-error-container text-light-on-error-container px-3 py-2 font-body text-body-sm">
          {error}
        </p>
      )}

      {mode === "signup" ? (
        <form action={signUp} className="flex flex-col gap-4">
          {next && <input type="hidden" name="next" value={next} />}
          <Field id="signup-name" name="name" label="Full name" type="text" placeholder="Abena Mensah" autoComplete="name" />
          <Field id="signup-email" name="email" label="Email address" type="email" placeholder="abena@example.com" autoComplete="email" />
          <Field id="signup-password" name="password" label="Password" type="password" placeholder="At least 8 characters" autoComplete="new-password" />
          <button type="submit" disabled={signingUp} className={submit}>
            {signingUp ? "Creating your profile…" : "Create profile & continue"}
          </button>
        </form>
      ) : (
        <form action={signIn} className="flex flex-col gap-4">
          {next && <input type="hidden" name="next" value={next} />}
          <Field id="signin-email" name="email" label="Email address" type="email" placeholder="abena@example.com" autoComplete="email" />
          <Field id="signin-password" name="password" label="Password" type="password" placeholder="Enter your password" autoComplete="current-password" />
          <button type="submit" disabled={signingIn} className={submit}>
            {signingIn ? "Signing in…" : "Sign in to Folio"}
          </button>
        </form>
      )}
    </div>
  );
}
