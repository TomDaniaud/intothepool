import { getSwimmer, listFollowedSwimmers, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MuteList } from "@/components/mute-list";
import { NotificationSettings } from "@/components/notification-settings";
import { PushToggle } from "@/components/push-toggle";
import { Chevron, PageHeader, SectionTitle } from "@/components/ui";
import { getUserAccount } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/server";
import { displayName } from "@/lib/format";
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
    <main>
      <PageHeader back={{ href: "/compte", label: "Compte" }}>
        <h1 className="display-l mt-1 uppercase">Notifications</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          Choisissez ce qui vous arrive, pour vous et pour les nageurs que vous suivez.
        </p>
      </PageHeader>

      <div className="border-b border-line">
        <PushToggle />
      </div>

      {swimmer ? (
        <section>
          <SectionTitle>Mes courses</SectionTitle>
          <p className="px-4 pb-3 text-[0.8125rem] text-text-secondary">
            Pour votre fiche, {displayName(swimmer.lastName, swimmer.firstName)}. Tout est activé au
            départ.
          </p>
          <div className="border-t border-line">
            <NotificationSettings initial={account.selfNotifications} scope="self" />
          </div>
        </section>
      ) : null}

      <section>
        <SectionTitle>Nageurs suivis</SectionTitle>
        <p className="px-4 pb-3 text-[0.8125rem] text-text-secondary">
          {account.profile === "swimmer"
            ? "Pour les nageurs que vous suivez. En tant que nageur, tout est activé au départ."
            : account.profile === "visitor"
              ? "Pour les nageurs que vous suivez. En tant que visiteur, le programme, la veille et les résultats sont activés au départ."
              : "Pour les nageurs que vous suivez. Les réglages de départ dépendent de votre profil, nageur ou visiteur."}
        </p>
        <div className="border-t border-line">
          <NotificationSettings initial={account.notifications} />
        </div>
      </section>

      <section>
        <SectionTitle aside={others.length > 0 ? `${others.length} suivis` : undefined}>
          Nageur par nageur
        </SectionTitle>
        {others.length > 0 ? (
          <>
            <p className="px-4 pb-3 text-[0.8125rem] text-text-secondary">
              Coupez un nageur pour ne plus recevoir ses notifications. Il reste dans Mes nageurs.
            </p>
            <div className="border-t border-line">
              <MuteList
                items={others.map((s) => ({
                  iuf: s.iuf,
                  name: displayName(s.lastName, s.firstName),
                  detail: [s.birthYear, s.clubName].filter(Boolean).join(" · "),
                  muted: s.muted,
                }))}
              />
            </div>
          </>
        ) : (
          <Link
            href="/mes-nageurs"
            className="flex items-center justify-between gap-3 border-y border-line px-4 py-3.5"
          >
            <span className="text-[0.9375rem] text-text-secondary">
              Vous ne suivez encore personne.
            </span>
            <Chevron />
          </Link>
        )}
      </section>
    </main>
  );
}
