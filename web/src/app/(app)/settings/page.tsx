import { requireUserId } from "@/server/auth";
import { db } from "@/server/db";
import { readSettings } from "@/server/queries/profile";
import { InterestPicker } from "@/components/InterestPicker";
import { card, h1, pageMain } from "@/components/ui";
import { DeleteAccountForm, PreferencesForm, ProfileForm } from "./forms";

export const metadata = { title: "Account Settings" };

export default async function SettingsPage() {
  const userId = await requireUserId();
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, handle: true, bio: true, location: true, email: true, interests: true, settings: true },
  });

  return (
    <main className={`${pageMain} max-w-3xl`}>
      <section className="flex flex-col gap-1">
        <h1 className={h1}>Settings</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">Manage your profile, privacy defaults, notifications, accessibility, and account security.</p>
      </section>
      <section className={`${card} p-6 flex flex-col gap-4`} aria-labelledby="profile-h">
        <h2 id="profile-h" className="font-title text-title-lg">Profile</h2>
        <ProfileForm user={user} />
      </section>
      <section className={`${card} p-6 flex flex-col gap-4`} aria-labelledby="interests-h">
        <h2 id="interests-h" className="font-title text-title-lg">Reading interests</h2>
        <InterestPicker initial={user.interests} />
      </section>
      <section className={`${card} p-6`}>
        <PreferencesForm settings={readSettings(user.settings)} />
      </section>
      <section className={`${card} p-6 flex flex-col gap-3 border border-light-error/30`} aria-labelledby="danger-h">
        <h2 id="danger-h" className="font-title text-title-lg text-light-error">Delete account</h2>
        <DeleteAccountForm email={user.email} />
      </section>
    </main>
  );
}
