/**
 * Retrait d'un nageur à sa demande (ou à celle de son représentant légal).
 * La fiche disparaît et la recherche ne le propose plus ; ses suivis et son historique
 * Extranat sont effacés. Les résultats archivés restent, car ils reproduisent des
 * classements officiels publiés par la FFN.
 */
import { eq } from "drizzle-orm";
import type { Database } from "./db/client";
import { follows, performances, swimmerHistorySync, swimmers } from "./db/schema";

/** Retire un nageur ; renvoie false si l'IUF est inconnu */
export async function hideSwimmer(db: Database, iuf: string): Promise<boolean> {
  const [row] = await db
    .update(swimmers)
    .set({ hiddenAt: new Date() })
    .where(eq(swimmers.iuf, iuf))
    .returning({ iuf: swimmers.iuf });
  if (!row) return false;
  await db.delete(follows).where(eq(follows.swimmerIuf, iuf));
  await db.delete(performances).where(eq(performances.swimmerIuf, iuf));
  await db.delete(swimmerHistorySync).where(eq(swimmerHistorySync.swimmerIuf, iuf));
  return true;
}

/** Annule un retrait (demande retirée, erreur d'IUF) */
export async function unhideSwimmer(db: Database, iuf: string): Promise<boolean> {
  const [row] = await db
    .update(swimmers)
    .set({ hiddenAt: null })
    .where(eq(swimmers.iuf, iuf))
    .returning({ iuf: swimmers.iuf });
  return row !== undefined;
}
