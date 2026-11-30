/**
 * Types de notifications des nageurs suivis, de l'engagement à l'archivage d'une compétition.
 * Chacun se désactive dans le compte ; sans choix explicite, le profil décide :
 * un nageur reçoit tout, un visiteur (parent, supporter) le programme, la veille et les résultats.
 */

export const NOTIFICATION_TYPES = [
  "engaged",
  "programme",
  "eve",
  "heats",
  "soon",
  "result",
  "qualified",
  "finalLane",
  "dayRecap",
  "official",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export type AccountProfile = "swimmer" | "visitor";

export const NOTIFICATION_INFO: Record<
  NotificationType,
  { label: string; description: string; moment: "avant" | "pendant" | "après" }
> = {
  engaged: {
    label: "Engagement",
    description: "Le nageur apparaît dans les engagés d'une compétition",
    moment: "avant",
  },
  programme: {
    label: "Programme",
    description: "Les horaires de ses courses sont publiés",
    moment: "avant",
  },
  eve: {
    label: "Veille de compétition",
    description: "La veille au soir : ses courses du lendemain",
    moment: "avant",
  },
  heats: {
    label: "Séries publiées",
    description: "Sa série et son couloir sont connus",
    moment: "pendant",
  },
  soon: {
    label: "Nage bientôt",
    description: "Environ une heure avant sa course",
    moment: "pendant",
  },
  result: {
    label: "Résultat",
    description: "Temps et place, record personnel, podium, disqualification",
    moment: "pendant",
  },
  qualified: {
    label: "Qualification",
    description: "Qualifié en finale ou en demi-finale, avec l'heure",
    moment: "pendant",
  },
  finalLane: {
    label: "Finale composée",
    description: "Son couloir en finale est connu",
    moment: "pendant",
  },
  dayRecap: {
    label: "Bilan de la journée",
    description: "En fin de journée : courses, records, finales",
    moment: "pendant",
  },
  official: {
    label: "Résultats officiels",
    description: "La compétition est archivée : le bilan complet",
    moment: "après",
  },
};

const VISITOR_DEFAULTS = new Set<NotificationType>(["programme", "eve", "result", "official"]);

/** Réglage par défaut d'un type selon le profil (un compte sans profil compte comme visiteur) */
export function defaultEnabled(type: NotificationType, profile: AccountProfile | null): boolean {
  return profile === "swimmer" || VISITOR_DEFAULTS.has(type);
}

export const isNotificationType = (v: unknown): v is NotificationType =>
  typeof v === "string" && (NOTIFICATION_TYPES as readonly string[]).includes(v);

/** Réglages effectifs : choix du compte, sinon défaut du profil */
export function resolveNotifications(
  profile: AccountProfile | null,
  choices: Record<string, boolean>,
): Record<NotificationType, boolean> {
  return Object.fromEntries(
    NOTIFICATION_TYPES.map((t) => [t, choices[t] ?? defaultEnabled(t, profile)]),
  ) as Record<NotificationType, boolean>;
}

/** Clé des choix pour la fiche du compte nageur (« Mes courses ») : `self:result`… */
export const selfKey = (type: NotificationType) => `self:${type}`;

/** Réglages effectifs pour sa propre fiche : tout est activé tant qu'on n'a rien coupé */
export function resolveSelfNotifications(
  choices: Record<string, boolean>,
): Record<NotificationType, boolean> {
  return Object.fromEntries(
    NOTIFICATION_TYPES.map((t) => [t, choices[selfKey(t)] ?? true]),
  ) as Record<NotificationType, boolean>;
}

/** Réglages d'un compte : nageurs suivis d'un côté, sa propre fiche (compte nageur) de l'autre */
export interface NotificationPrefs {
  followed: Record<NotificationType, boolean>;
  self: Record<NotificationType, boolean>;
  /** Fiche du compte nageur, null pour un visiteur */
  swimmerIuf: string | null;
}

/** Le compte veut-il ce type de notification pour ce nageur ? */
export function notificationEnabled(
  prefs: NotificationPrefs | undefined,
  iuf: string,
  type: NotificationType,
): boolean {
  if (!prefs) return false;
  return (prefs.swimmerIuf === iuf ? prefs.self : prefs.followed)[type];
}

/**
 * Heures calmes (22 h – 7 h, heure de Paris) : seuls les résultats d'une session du soir
 * passent ; le reste attend le passage suivant hors de cette plage.
 */
export function allowedAt(type: NotificationType, parisHour: number): boolean {
  if (parisHour >= 7 && parisHour < 22) return true;
  return type === "result" || type === "qualified";
}
