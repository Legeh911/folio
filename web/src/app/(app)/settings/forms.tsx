"use client";

import { useActionState } from "react";
import { deleteAccountAction, updateProfileAction, updateSettingsAction } from "@/server/actions/profile";
import type { UserSettings } from "@/server/queries/profile";
import { dangerBtn, input, label, primaryBtn } from "@/components/ui";

function Status({ state }: { state?: { error?: string; ok?: boolean } }) {
  if (state?.error) return <span role="alert" className="font-body text-body-sm text-light-error">{state.error}</span>;
  if (state?.ok) return <span role="status" className="font-body text-body-sm text-success">Saved</span>;
  return null;
}

export function ProfileForm({ user }: { user: { name: string; handle: string; bio: string | null; location: string | null } }) {
  const [state, action, pending] = useActionState(updateProfileAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="flex flex-col gap-1.5"><label htmlFor="name" className={label}>Name</label><input id="name" name="name" defaultValue={user.name} required className={input} /></div>
        <div className="flex flex-col gap-1.5"><label htmlFor="handle" className={label}>Handle</label><input id="handle" name="handle" defaultValue={user.handle} required className={input} /></div>
        <div className="flex flex-col gap-1.5"><label htmlFor="location" className={label}>Location</label><input id="location" name="location" defaultValue={user.location ?? ""} className={input} /></div>
      </div>
      <div className="flex flex-col gap-1.5"><label htmlFor="bio" className={label}>Bio</label><textarea id="bio" name="bio" rows={3} maxLength={500} defaultValue={user.bio ?? ""} className={input} /></div>
      <div className="flex items-center gap-3"><button type="submit" disabled={pending} className={primaryBtn}>{pending ? "Saving…" : "Save profile"}</button><Status state={state} /></div>
    </form>
  );
}

function Toggle({ name, title, desc, checked }: { name: string; title: string; desc?: string; checked: boolean }) {
  return (
    <label className="flex items-start justify-between gap-4 py-3 cursor-pointer">
      <span className="flex flex-col">
        <span className="font-title text-title-sm text-light-on-surface">{title}</span>
        {desc && <span className="font-body text-body-sm text-light-on-surface-variant">{desc}</span>}
      </span>
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-1 w-5 h-5 accent-light-primary shrink-0" />
    </label>
  );
}

export function PreferencesForm({ settings }: { settings: UserSettings }) {
  const [state, action, pending] = useActionState(updateSettingsAction, undefined);
  const n = settings.notify ?? {};
  return (
    <form action={action} className="flex flex-col gap-6">
      <fieldset className="flex flex-col divide-y divide-light-outline-variant/40">
        <legend className="font-title text-title-lg text-light-on-surface mb-1">Privacy</legend>
        <Toggle name="privateNotesDefault" title="Keep personal notes private by default" desc="Notes and highlights stay private unless you deliberately share them to a room." checked={settings.privateNotesDefault !== false} />
        <Toggle name="showActivity" title="Show reading activity on profile" desc="Allow other readers to see completed books and public room threads." checked={settings.showActivity !== false} />
      </fieldset>
      <fieldset className="flex flex-col divide-y divide-light-outline-variant/40">
        <legend className="font-title text-title-lg text-light-on-surface mb-1">Notifications</legend>
        <Toggle name="notifyInvites" title="Room invitations" checked={n.invites !== false} />
        <Toggle name="notifyReplies" title="Comments & replies on my threads" checked={n.replies !== false} />
        <Toggle name="notifyHighlights" title="New shared highlights in joined rooms" checked={n.highlights !== false} />
        <Toggle name="notifyEmail" title="Also email me these notifications" desc="Sent to your account email address." checked={n.email === true} />
      </fieldset>
      <fieldset className="flex flex-col gap-3">
        <legend className="font-title text-title-lg text-light-on-surface mb-1">Accessibility & reader defaults</legend>
        <label className="flex items-center justify-between gap-4">
          <span className="font-title text-title-sm">Default reader theme</span>
          <select name="defaultTheme" defaultValue={settings.defaultTheme ?? settings.reader?.theme ?? "light"} className={`${input} max-w-40`}>
            <option value="light">Light</option><option value="warm">Warm</option><option value="dark">Dark</option>
          </select>
        </label>
        <Toggle name="reduceMotion" title="Reduce motion" checked={!!settings.reduceMotion} />
      </fieldset>
      <div className="flex items-center gap-3"><button type="submit" disabled={pending} className={primaryBtn}>{pending ? "Saving…" : "Save settings"}</button><Status state={state} /></div>
    </form>
  );
}

export function DeleteAccountForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(deleteAccountAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="font-body text-body-md">Permanently delete your Folio account, uploads, notes and reading history. This can&apos;t be undone.</p>
      <label htmlFor="confirm" className={label}>Type <strong>{email}</strong> to confirm</label>
      <div className="flex flex-wrap gap-3">
        <input id="confirm" name="confirm" autoComplete="off" className={`${input} max-w-sm`} />
        <button type="submit" disabled={pending} className={dangerBtn}>{pending ? "Deleting…" : "Delete account"}</button>
      </div>
      {state?.error && <span role="alert" className="font-body text-body-sm text-light-error">{state.error}</span>}
    </form>
  );
}
