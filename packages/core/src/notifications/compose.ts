/**
 * Des événements détectés pendant un passage aux messages envoyés à chaque compte : filtre
 * par réglages et heures calmes, puis regroupement (plusieurs nageurs suivis dans la même
 * compétition → un seul message, résumé en une phrase). Fonctions pures.
 *
 * Trois formes pour un même événement :
 * perso    sa propre fiche (compte nageur), sans prénom : « 4 courses dès samedi »
 * suivi    un nageur suivi : « Nora nage 4 courses dès samedi »
 * groupé   plusieurs nageurs suivis : « Nora et Titouan nagent 9 courses dès samedi »
 */
import type { PushMessage } from "../push";
import {
  allowedAt,
  type NotificationPrefs,
  type NotificationType,
  notificationEnabled,
} from "./types";

/** À qui s'adresse le message */
export interface Who {
  /** Sa propre fiche : pas de prénom, forme neutre */
  self: boolean;
  /** « Nora », « Nora et Titouan », « Nora et 4 autres nageurs » */
  names: string;
  plural: boolean;
  /** Tous les nageurs concernés sont des nageuses (accord) */
  feminine: boolean;
}

/** Données d'un événement, additionnées quand plusieurs se regroupent */
export interface Facts {
  courses?: number;
  records?: number;
  finals?: number;
  podiums?: number;
  relays?: number;
  bestRank?: number | null;
  /** Heure de départ (première course) */
  at?: Date;
  /** Épreuve abrégée : « 50 Pap » */
  race?: string;
  round?: string | null;
  heat?: number | null;
  lane?: number | null;
}

export interface Candidate {
  type: NotificationType;
  /** Clé d'envoi : un même événement n'est jamais annoncé deux fois au même compte */
  key: string;
  users: string[];
  iuf: string;
  /** Prénom du nageur */
  name: string;
  gender: string | null;
  competitionId: string;
  url: string;
  facts?: Facts;
  /** Titre et texte, pour ce candidat seul ou pour tous ceux de son groupe */
  text: (list: Candidate[], who: Who) => { title: string; body: string };
  /**
   * Regroupement : les candidats de même type et de même groupe forment un seul message pour
   * un compte qui en reçoit plusieurs (autre nageur, autre course)
   */
  group?: { key: string; url: string };
}

/** « Titouan », « Titouan et Younes », « Titouan et 2 autres nageurs » */
export function joinNames(names: string[]): string {
  const unique = [...new Set(names)];
  if (unique.length <= 2) return unique.join(" et ");
  return `${unique[0]} et ${unique.length - 1} autres nageurs`;
}

export function whoOf(list: Candidate[], self: boolean): Who {
  const names = [...new Set(list.map((c) => c.name))];
  return {
    self,
    names: joinNames(names),
    plural: names.length > 1,
    feminine: list.every((c) => c.gender === "F"),
  };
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
    const own = settings.get(userId)?.swimmerIuf ?? null;
    const isSelf = (list: Candidate[]) => own !== null && list.every((c) => c.iuf === own);
    for (const list of groups.values()) {
      const first = list[0];
      if (!first) continue;
      const tag = `${first.type}-${first.competitionId}`;
      if (list.length === 1 || !first.group) {
        for (const c of list) {
          out.push({
            userId,
            keys: [c.key],
            message: {
              ...c.text([c], whoOf([c], isSelf([c]))),
              url: c.url,
              tag: `${tag}-${c.iuf}`,
            },
          });
        }
        continue;
      }
      out.push({
        userId,
        keys: list.map((c) => c.key),
        message: {
          ...first.text(list, whoOf(list, isSelf(list))),
          // Un seul nageur (plusieurs courses) : sa fiche ; sinon Mes nageurs
          url: new Set(list.map((c) => c.iuf)).size === 1 ? first.url : first.group.url,
          tag,
        },
      });
    }
  }
  return out;
}
