/**
 * Des événements détectés pendant un passage aux messages envoyés à chaque compte : filtre
 * par réglages et heures calmes, puis regroupement (plusieurs nageurs suivis dans la même
 * compétition → un seul message). Fonctions pures.
 */
import type { PushMessage } from "../push";
import {
  allowedAt,
  type NotificationPrefs,
  type NotificationType,
  notificationEnabled,
} from "./types";

export interface Candidate {
  type: NotificationType;
  /** Clé d'envoi : un même événement n'est jamais annoncé deux fois au même compte */
  key: string;
  users: string[];
  iuf: string;
  /** Prénom du nageur */
  name: string;
  competitionId: string;
  /** Message quand le nageur est seul concerné */
  title: string;
  body: string;
  url: string;
  /**
   * Regroupement : les candidats de même type et de même groupe forment un seul message pour
   * un compte qui suit plusieurs nageurs (titre commun, une ligne par nageur)
   */
  group?: { key: string; title: (names: string) => string; line: string; url: string };
}

/** « Titouan », « Titouan et Younes », « Titouan, Younes et Léa » */
export function joinNames(names: string[]): string {
  const unique = [...new Set(names)];
  if (unique.length <= 1) return unique[0] ?? "";
  return `${unique.slice(0, -1).join(", ")} et ${unique.at(-1)}`;
}

export interface Outgoing {
  userId: string;
  keys: string[];
  message: PushMessage;
}

/**
 * Messages à envoyer : un compte ne reçoit que les types qu'il a gardés (pour sa propre fiche
 * ou pour ses nageurs suivis), et pendant les heures
 * calmes seulement les résultats. Les clés non retenues ne sont pas réservées : l'événement
 * pourra partir au passage suivant (ex. le programme publié la nuit part le matin).
 */
export function composeMessages(
  candidates: Candidate[],
  settings: Map<string, NotificationPrefs>,
  parisHour: number,
): Outgoing[] {
  const byUser = new Map<string, Map<string, Candidate[]>>();
  for (const c of candidates) {
    if (!allowedAt(c.type, parisHour)) continue;
    for (const userId of c.users) {
      if (!notificationEnabled(settings.get(userId), c.iuf, c.type)) continue;
      const groups = byUser.get(userId) ?? new Map<string, Candidate[]>();
      const groupKey = c.group ? `${c.type}|${c.group.key}` : `${c.type}|${c.key}`;
      groups.set(groupKey, [...(groups.get(groupKey) ?? []), c]);
      byUser.set(userId, groups);
    }
  }

  const out: Outgoing[] = [];
  for (const [userId, groups] of byUser) {
    for (const list of groups.values()) {
      const first = list[0];
      if (!first) continue;
      const tag = `${first.type}-${first.competitionId}`;
      if (list.length === 1 || !first.group) {
        for (const c of list) {
          out.push({
            userId,
            keys: [c.key],
            message: { title: c.title, body: c.body, url: c.url, tag: `${tag}-${c.iuf}` },
          });
        }
        continue;
      }
      out.push({
        userId,
        keys: list.map((c) => c.key),
        message: {
          title: first.group.title(joinNames(list.map((c) => c.name))),
          body: list.map((c) => c.group?.line ?? c.body).join("\n"),
          url: first.group.url,
          tag,
        },
      });
    }
  }
  return out;
}
