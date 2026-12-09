"use client";

import { useActionState, useState, useTransition } from "react";
import type { RoomRole } from "@prisma/client";
import { changeRoleAction, updateRoomSettingsAction } from "@/server/actions/moderation";
import { getShareLinkAction, inviteByEmailAction, resetShareLinkAction } from "@/server/actions/invites";
import { input, label, primaryBtn, secondaryBtn } from "@/components/ui";

const ROLES: { value: RoomRole; label: string }[] = [
  { value: "ADMIN", label: "Admin" },
  { value: "MODERATOR", label: "Moderator" },
  { value: "MEMBER", label: "Member" },
];

export function RoleSelect({ roomId, userId, role, allowed }: { roomId: string; userId: string; role: RoomRole; allowed: RoomRole[] }) {
  const [value, setValue] = useState(role);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <select
        aria-label="Role"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as RoomRole;
          const prev = value;
          setValue(next);
          start(async () => {
            const r = await changeRoleAction(roomId, userId, next);
            if (r?.error) { setError(r.error); setValue(prev); } else setError(undefined);
          });
        }}
        className="rounded bg-light-surface-container-low border-none px-3 py-1.5 font-label text-label-md focus:outline-none focus:ring-2 focus:ring-light-primary"
      >
        {ROLES.filter((r) => allowed.includes(r.value) || r.value === role).map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
      </select>
      {error && <span role="alert" className="font-body text-body-sm text-light-error">{error}</span>}
    </span>
  );
}

export function InviteByEmail({ roomId }: { roomId: string }) {
  const [state, action, pending] = useActionState(inviteByEmailAction.bind(null, roomId), undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <input name="emails" required placeholder="Invite by email…  (separate several with commas)" aria-label="Email addresses to invite" className={`${input} flex-1 min-w-60`} />
        <button type="submit" disabled={pending} className={primaryBtn}>{pending ? "Sending…" : "Send invite"}</button>
      </div>
      {state?.error && <p role="alert" className="font-body text-body-sm text-light-error">{state.error}</p>}
      {state?.ok && <p role="status" className="font-body text-body-sm text-success">{state.ok}</p>}
    </form>
  );
}

export function ShareLink({ roomId }: { roomId: string }) {
  const [url, setUrl] = useState<string>();
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  const run = (fn: typeof getShareLinkAction, copied: string) =>
    start(async () => {
      const r = await fn(roomId);
      if ("error" in r) return setMsg(r.error);
      const full = location.origin + r.path;
      setUrl(full);
      try {
        await navigator.clipboard.writeText(full);
        setMsg(copied);
      } catch {
        setMsg("Copy the link below.");
      }
    });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => run(getShareLinkAction, "Link copied")} className={secondaryBtn}>
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">link</span>
          Copy invite link
        </button>
        {url && (
          <button type="button" disabled={pending} onClick={() => confirm("Reset the link? The old one will stop working.") && run(resetShareLinkAction, "New link copied — the old one no longer works")} className={secondaryBtn}>
            Reset link
          </button>
        )}
      </div>
      {url && <input readOnly value={url} aria-label="Invite link" onFocus={(e) => e.target.select()} className={`${input} font-mono text-mono-md`} />}
      {msg && <p role="status" className="font-body text-body-sm text-light-on-surface-variant">{msg}. Anyone with the link can join without approval for 14 days.</p>}
    </div>
  );
}

export function RoomSettingsForm({ roomId, room }: { roomId: string; room: { name: string; description: string | null; visibility: "PUBLIC" | "PRIVATE"; requiresApproval: boolean; moderatorsCanAssignChallenges: boolean } }) {
  const [state, action, pending] = useActionState(updateRoomSettingsAction.bind(null, roomId), undefined);
  const [visibility, setVisibility] = useState(room.visibility);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5"><label htmlFor="rs-name" className={label}>Room name</label><input id="rs-name" name="name" defaultValue={room.name} required className={input} /></div>
      <div className="flex flex-col gap-1.5"><label htmlFor="rs-desc" className={label}>Description</label><textarea id="rs-desc" name="description" rows={3} defaultValue={room.description ?? ""} className={input} /></div>
      <label className="flex items-center justify-between gap-4">
        <span className="font-title text-title-sm">Visibility</span>
        <select name="visibility" value={visibility} onChange={(e) => setVisibility(e.target.value as "PUBLIC" | "PRIVATE")} className={`${input} max-w-40`}>
          <option value="PUBLIC">Public</option><option value="PRIVATE">Private</option>
        </select>
      </label>
      <label className="flex items-center justify-between gap-4">
        <span className="flex flex-col"><span className="font-title text-title-sm">Require admin approval for new members</span>
          {visibility === "PRIVATE" && <span className="font-body text-body-sm text-light-on-surface-variant">Always on for private rooms.</span>}</span>
        <input type="checkbox" name="requiresApproval" defaultChecked={room.requiresApproval} disabled={visibility === "PRIVATE"} className="w-5 h-5 accent-light-primary" />
      </label>
      <label className="flex items-center justify-between gap-4">
        <span className="font-title text-title-sm">Moderators can assign reading challenges</span>
        <input type="checkbox" name="moderatorsCanAssignChallenges" defaultChecked={room.moderatorsCanAssignChallenges} className="w-5 h-5 accent-light-primary" />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={primaryBtn}>{pending ? "Saving…" : "Save settings"}</button>
        {state?.error && <span role="alert" className="font-body text-body-sm text-light-error">{state.error}</span>}
        {state?.ok && <span role="status" className="font-body text-body-sm text-success">{state.ok}</span>}
      </div>
    </form>
  );
}
