import { getSwimmer, listFollowedSwimmers, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MuteList } from "@/components/mute-list";
import { NotificationSettings } from "@/components/notification-settings";
import { PushToggle } from "@/components/push-toggle";
import { SettingsGroup, SettingsLink } from "@/components/settings-list";
import { PageHeader } from "@/components/ui";
import { getUserAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { displayName, titleCase } from "@/lib/format";
import { getDb } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Notifications",
  robots: { index: false, follow: false },
};

/**
 * Notifications du compte : activation sur l'appareil, puis « Mes courses » (compte nageur,
 * sa propre fiche), les nageurs suivis type par type, et les nageurs coupés un par un.
 */
export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?suite=${encodeURIComponent("/compte/notifications")}`);
  const account = await getUserAccount(user);
  if (!account) redirect("/compte");
  const db = getDb();
  const selfIuf = account.profile === "swimmer" ? account.swimmerIuf : null;
  const [swimmer, followed] = await Promise.all([
    selfIuf ? getSwimmer(db, selfIuf) : null,
    listFollowedSwimmers(db, user.id, todayInParis()),
  ]);
  const others = followed.filter((s) => s.iuf !== selfIuf);

  return (
    <main className="pb-8">
      <PageHeader back={{ href: "/compte", label: "Compte" }}>
        <h1 className="display-l mt-1 uppercase">Notifications</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          Choisissez ce qui vous arrive, pour vous et pour les nageurs que vous suivez.
        </p>
      </PageHeader>

      <SettingsGroup label="Cet appareil">
        <PushToggle />
      </SettingsGroup>

      {swimmer ? (
        <SettingsGroup
          label="Mes courses"
          intro={`Pour votre fiche, ${displayName(swimmer.lastName, swimmer.firstName)}. Tout est activé au départ.`}
        >
          <NotificationSettings initial={account.selfNotifications} scope="self" />
        </SettingsGroup>
      ) : null}

      <SettingsGroup
        label="Nageurs suivis"
        intro={
          account.profile === "swimmer"
            ? "Pour les nageurs que vous suivez. En tant que nageur, tout est activé au départ."
            : account.profile === "visitor"
              ? "Pour les nageurs que vous suivez. En tant que visiteur, le programme, la veille et les résultats sont activés au départ."
              : "Pour les nageurs que vous suivez. Les réglages de départ dépendent de votre profil, nageur ou visiteur."
        }
      >
        <NotificationSettings initial={account.notifications} />
      </SettingsGroup>

      <SettingsGroup
        label="Nageur par nageur"
        aside={others.length > 0 ? `${others.length} suivis` : undefined}
        intro={
          others.length > 0
            ? "Coupez un nageur pour ne plus recevoir ses notifications. Il reste dans Mes nageurs."
            : undefined
        }
      >
        {others.length > 0 ? (
          <MuteList
            items={others.map((s) => ({
              iuf: s.iuf,
              name: displayName(s.lastName, s.firstName),
              detail: [s.birthYear, s.clubName ? titleCase(s.clubName) : null]
                .filter(Boolean)
                .join(" · "),
              muted: s.muted,
            }))}
          />
        ) : (
          <SettingsLink href="/mes-nageurs" label="Vous ne suivez encore personne" />
        )}
      </SettingsGroup>
    </main>
  );
}
