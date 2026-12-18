import { redirect } from "next/navigation";
import { StudioNotice } from "@/components/studio/gate";
import { defaultSwimmer, studioAccess } from "@/lib/studio/server";

export const dynamic = "force-dynamic";

/** Entrée du studio : ouvre la fiche du compte, sinon le premier nageur suivi */
export default async function StudioHome() {
  const access = await studioAccess();
  if (access.state !== "ok") return <StudioNotice state={access.state} />;
  const iuf = await defaultSwimmer(access.user.id);
  if (iuf) redirect(`/studio/${iuf}`);
  return <StudioNotice state="empty" />;
}
