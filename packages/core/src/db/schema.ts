/**
 * Schéma de la base Intothepool.
 *
 * Conventions :
 * - les identifiants FFN stables (IUF, id de compétition, id de structure) sont des clés naturelles ;
 * - les temps sont stockés en centièmes de seconde (entier) : `timeCs` ;
 * - une compétition « figée » ne change plus : elle est servie uniquement depuis la base.
 */
import type {
  ClubRanking,
  HeatLane,
  Passage,
  RankingField,
  RankingRow,
  SwimmerEntries,
} from "@intothepool/ffn";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const genderEnum = pgEnum("gender", ["F", "M", "X"]);
export const competitionLevelEnum = pgEnum("competition_level", [
  "INTERNATIONAL",
  "NATIONAL",
  "REGIONAL",
  "DEPARTEMENTAL",
]);
/** active : visible sur LiveFFN et resynchronisée ; frozen : terminée et copiée ; removed : retirée de LiveFFN avant d'être figée */
export const competitionStatusEnum = pgEnum("competition_status", ["active", "frozen", "removed"]);
export const strokeEnum = pgEnum("stroke", ["NL", "DOS", "BRASSE", "PAP", "4N"]);
/** foreign : équipe étrangère (identifiant LiveFFN `ban:…`) */
export const structureKindEnum = pgEnum("structure_kind", ["club", "region", "foreign", "other"]);
export const resultStatusEnum = pgEnum("result_status", ["OK", "DSQ", "DNS", "DNF"]);

// ---------------------------------------------------------------------------
// Référentiel
// ---------------------------------------------------------------------------

/** Clubs et autres structures (sélections régionales…) */
export const structures = pgTable("structures", {
  /** Identifiant LiveFFN ; préfixé par `ban:` pour une équipe étrangère */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  kind: structureKindEnum("kind").notNull().default("club"),
  /** Numéro FFN, ex. "33507400628" (contient le département) */
  ffnCode: text("ffn_code"),
  region: text("region"),
  ...timestamps,
});

/** Nageurs, identifiés par leur IUF (identifiant unique FFN) */
export const swimmers = pgTable(
  "swimmers",
  {
    iuf: text("iuf").primaryKey(),
    lastName: text("last_name").notNull(),
    firstName: text("first_name").notNull(),
    birthYear: smallint("birth_year"),
    gender: genderEnum("gender"),
    structureId: text("structure_id").references(() => structures.id, { onDelete: "set null" }),
    /** "nom prénom" normalisé (minuscules, sans accents) pour l'autocomplétion */
    searchName: text("search_name").notNull(),
    /**
     * Retrait à la demande du nageur (ou de son représentant) : plus de fiche ni de recherche.
     * La ligne reste, car les résultats archivés y font référence.
     */
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("swimmers_search_name_trgm").using("gin", sql`${t.searchName} gin_trgm_ops`)],
);

// ---------------------------------------------------------------------------
// Compétitions
// ---------------------------------------------------------------------------

export const competitions = pgTable(
  "competitions",
  {
    /** Identifiant LiveFFN de la compétition */
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    location: text("location"),
    level: competitionLevelEnum("level").notNull(),
    poolSize: smallint("pool_size"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    imageUrl: text("image_url"),
    status: competitionStatusEnum("status").notNull().default("active"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    /** Nombre de nageurs annoncé par la liste LiveFFN au dernier passage */
    listedSwimmers: integer("listed_swimmers"),
    /** Nombre annoncé par la liste quand les participants ont été relus pour la dernière fois */
    indexedSwimmers: integer("indexed_swimmers"),
    /** Dernière lecture des participants (relus si le nombre annoncé change, et chaque jour) */
    participantsSyncedAt: timestamp("participants_synced_at", { withTimezone: true }),
    /** Dernière lecture du programme */
    programmeSyncedAt: timestamp("programme_synced_at", { withTimezone: true }),
    frozenAt: timestamp("frozen_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("competitions_status_start").on(t.status, t.startDate)],
);

/** Nageurs inscrits à une compétition : alimente l'index global et la recherche nageur → compétitions */
export const competitionSwimmers = pgTable(
  "competition_swimmers",
  {
    competitionId: text("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    swimmerIuf: text("swimmer_iuf")
      .notNull()
      .references(() => swimmers.iuf, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.competitionId, t.swimmerIuf] }),
    index("competition_swimmers_swimmer").on(t.swimmerIuf),
  ],
);

/**
 * Tours d'épreuve d'une compétition : une ligne par tour (séries, finale A U15…).
 * Plusieurs tours partagent le même identifiant d'épreuve LiveFFN (`ffn_event_id`) ;
 * le libellé du programme est unique dans une compétition.
 */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    competitionId: text("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    /** Identifiant d'épreuve côté LiveFFN, quand il est connu */
    ffnEventId: text("ffn_event_id"),
    label: text("label").notNull(),
    distance: smallint("distance").notNull(),
    stroke: strokeEnum("stroke").notNull(),
    gender: genderEnum("gender").notNull(),
    isRelay: boolean("is_relay").notNull().default(false),
    /** Tour tel qu'affiché par la source : "Séries", "Finale A"… */
    round: text("round"),
    /** Catégorie d'âge du tour, ex. "U15" */
    category: text("category"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    /** Paramètres LiveFFN de la page des séries (null tant qu'elles ne sont pas publiées) */
    heatsRef: jsonb("heats_ref").$type<{
      catId: string;
      eprId: string;
      typId: string;
      numEpreuve: string;
    }>(),
    /** Dernière lecture de la composition des séries sur LiveFFN (lignes de `heats`) */
    heatsReadAt: timestamp("heats_read_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("events_competition_label").on(t.competitionId, t.label),
    index("events_competition_ffn_event").on(t.competitionId, t.ffnEventId),
  ],
);

/**
 * Séries d'une épreuve, telles que LiveFFN les compose : enregistrées à chaque lecture de la page
 * des séries (voir live-store.ts), gardées après la compétition.
 */
export const heats = pgTable(
  "heats",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    number: smallint("number").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    /** Heure affichée par LiveFFN, ex. "10:44" */
    time: text("time"),
    /** Couloirs : nageur (ou équipe de relais), club, temps d'engagement */
    lanes: jsonb("lanes").$type<HeatLane[]>().notNull().default([]),
    ...timestamps,
  },
  (t) => [uniqueIndex("heats_event_number").on(t.eventId, t.number)],
);

/**
 * Fiche d'engagements d'un nageur à une compétition (séries, couloirs, temps d'engagement), telle
 * que LiveFFN la publie : enregistrée à chaque lecture, gardée après la compétition.
 */
export const entrySheets = pgTable(
  "entry_sheets",
  {
    competitionId: text("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    /** Pas de clé étrangère : le nageur peut manquer à l'index */
    iuf: text("iuf").notNull(),
    sheet: jsonb("sheet").$type<SwimmerEntries>().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.competitionId, t.iuf] }), index("entry_sheets_iuf").on(t.iuf)],
);

/** Engagements individuels (nageur × épreuve) */
export const entries = pgTable(
  "entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    swimmerIuf: text("swimmer_iuf")
      .notNull()
      .references(() => swimmers.iuf, { onDelete: "cascade" }),
    heatId: uuid("heat_id").references(() => heats.id, { onDelete: "set null" }),
    lane: smallint("lane"),
    entryTimeCs: integer("entry_time_cs"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("entries_event_swimmer").on(t.eventId, t.swimmerIuf),
    index("entries_swimmer").on(t.swimmerIuf),
  ],
);

/** Équipes de relais engagées dans un tour */
export const relayTeams = pgTable(
  "relay_teams",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    structureId: text("structure_id").references(() => structures.id, { onDelete: "set null" }),
    /** Nom affiché (club, éventuellement numéroté s'il engage plusieurs équipes) */
    name: text("name").notNull(),
    heatId: uuid("heat_id").references(() => heats.id, { onDelete: "set null" }),
    lane: smallint("lane"),
    entryTimeCs: integer("entry_time_cs"),
    ...timestamps,
  },
  (t) => [index("relay_teams_event").on(t.eventId)],
);

/** Relayeurs d'une équipe, dans l'ordre ; l'IUF peut manquer tant que seules les séries sont connues */
export const relayLegs = pgTable(
  "relay_legs",
  {
    relayTeamId: uuid("relay_team_id")
      .notNull()
      .references(() => relayTeams.id, { onDelete: "cascade" }),
    legOrder: smallint("leg_order").notNull(),
    swimmerIuf: text("swimmer_iuf").references(() => swimmers.iuf, { onDelete: "set null" }),
    swimmerName: text("swimmer_name").notNull(),
    legTimeCs: integer("leg_time_cs"),
  },
  (t) => [
    primaryKey({ columns: [t.relayTeamId, t.legOrder] }),
    index("relay_legs_swimmer").on(t.swimmerIuf),
  ],
);

/** Résultats : soit d'un nageur (individuel), soit d'une équipe de relais */
export const results = pgTable(
  "results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    swimmerIuf: text("swimmer_iuf").references(() => swimmers.iuf, { onDelete: "cascade" }),
    relayTeamId: uuid("relay_team_id").references(() => relayTeams.id, { onDelete: "cascade" }),
    status: resultStatusEnum("status").notNull().default("OK"),
    /** Motif affiché pour un forfait ou une disqualification */
    statusDetail: text("status_detail"),
    horsConcours: boolean("hors_concours").notNull().default(false),
    rank: smallint("rank"),
    timeCs: integer("time_cs"),
    points: smallint("points"),
    reactionCs: smallint("reaction_cs"),
    qualification: text("qualification"),
    remark: text("remark"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("results_event_swimmer").on(t.eventId, t.swimmerIuf),
    uniqueIndex("results_event_relay_team").on(t.eventId, t.relayTeamId),
    index("results_swimmer").on(t.swimmerIuf),
    check("results_one_owner", sql`(${t.swimmerIuf} is null) <> (${t.relayTeamId} is null)`),
  ],
);

/** Temps de passage (cumulés) d'un résultat */
export const splits = pgTable(
  "splits",
  {
    resultId: uuid("result_id")
      .notNull()
      .references(() => results.id, { onDelete: "cascade" }),
    distance: smallint("distance").notNull(),
    cumulativeCs: integer("cumulative_cs").notNull(),
  },
  (t) => [primaryKey({ columns: [t.resultId, t.distance] })],
);

// ---------------------------------------------------------------------------
// Limitation de débit des routes publiques
// ---------------------------------------------------------------------------

/**
 * Compteurs par visiteur et par fenêtre de temps. La clé contient une empreinte
 * de l'IP (hachée et salée), jamais l'IP en clair. Lignes purgées après un jour.
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.windowStart] }),
    index("rate_limits_window").on(t.windowStart),
  ],
);

// ---------------------------------------------------------------------------
// Historique Extranat (premium)
// ---------------------------------------------------------------------------

export const poolSizeEnum = pgEnum("pool_size", ["25", "50"]);
export const levelCodeEnum = pgEnum("level_code", ["INT", "NAT", "ZON", "REG", "DEP", "OTHER"]);

/** Performances individuelles d'un nageur, telles que publiées par Extranat */
export const performances = pgTable(
  "performances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    swimmerIuf: text("swimmer_iuf")
      .notNull()
      .references(() => swimmers.iuf, { onDelete: "cascade" }),
    distance: smallint("distance").notNull(),
    stroke: strokeEnum("stroke").notNull(),
    poolSize: poolSizeEnum("pool_size").notNull(),
    timeCs: integer("time_cs").notNull(),
    performedOn: date("performed_on").notNull(),
    age: smallint("age"),
    points: smallint("points"),
    city: text("city"),
    country: text("country"),
    level: levelCodeEnum("level").notNull(),
    /** Identifiants Extranat (différents de LiveFFN) */
    extranatCompetitionId: text("extranat_competition_id"),
    extranatEventId: text("extranat_event_id"),
    clubName: text("club_name"),
    /** Temps de passage cumulés, arrivée exclue ; null : historique lu avant leur prise en charge */
    splits: jsonb("splits").$type<Passage[]>(),
  },
  (t) => [
    index("performances_swimmer_event").on(
      t.swimmerIuf,
      t.distance,
      t.stroke,
      t.poolSize,
      t.performedOn,
    ),
    // Une même course n'apparaît qu'une fois (Extranat peut lister plusieurs tours le même jour)
    uniqueIndex("performances_unique").on(
      t.swimmerIuf,
      t.distance,
      t.stroke,
      t.poolSize,
      t.performedOn,
      t.timeCs,
      t.extranatCompetitionId,
    ),
  ],
);

/** Date de la dernière lecture de l'historique Extranat d'un nageur */
export const swimmerHistorySync = pgTable("swimmer_history_sync", {
  swimmerIuf: text("swimmer_iuf")
    .primaryKey()
    .references(() => swimmers.iuf, { onDelete: "cascade" }),
  syncedAt: timestamp("synced_at", { withTimezone: true }).notNull(),
  performanceCount: integer("performance_count").notNull(),
});

/**
 * Classements nationaux Extranat, lus à la demande par le studio : une ligne par épreuve, saison,
 * bassin et âge. Une saison terminée n'est lue qu'une fois.
 */
export const rankings = pgTable(
  "rankings",
  {
    /** Saison Extranat : année civile depuis 2022 */
    season: smallint("season").notNull(),
    poolSize: poolSizeEnum("pool_size").notNull(),
    gender: genderEnum("gender").notNull(),
    distance: smallint("distance").notNull(),
    stroke: strokeEnum("stroke").notNull(),
    /** Âge (12 à 24 ans) ; 0 : toutes catégories */
    age: smallint("age").notNull(),
    /** Région ou département (identifiant Extranat) ; 0 : toute la France */
    area: smallint("area").notNull().default(0),
    /** Nombre de nageurs classés */
    total: integer("total").notNull(),
    /** Les 100 premiers, tels que publiés */
    rows: jsonb("rows").$type<RankingRow[]>().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
    /** Tous les classés (identifiants et temps), null tant que la page complète n'a pas été lue */
    field: jsonb("field").$type<RankingField>(),
    fieldReadAt: timestamp("field_read_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({
      columns: [t.season, t.poolSize, t.gender, t.distance, t.stroke, t.age, t.area],
    }),
  ],
);

/** Nageurs classés d'un club sur une saison, toutes épreuves individuelles réunies */
export const clubRankings = pgTable(
  "club_rankings",
  {
    /** Identifiant FFN du club (`structures.id`) ; sans clé étrangère, un club peut manquer */
    clubId: text("club_id").notNull(),
    season: smallint("season").notNull(),
    poolSize: poolSizeEnum("pool_size").notNull(),
    gender: genderEnum("gender").notNull(),
    content: jsonb("content").$type<ClubRanking>().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.clubId, t.season, t.poolSize, t.gender] })],
);

// ---------------------------------------------------------------------------
// Suivi de nageurs (comptes)
// ---------------------------------------------------------------------------

/**
 * Nageurs suivis par un compte. `user_id` est l'identifiant Neon Auth (schéma neon_auth) :
 * pas de clé étrangère vers un schéma géré par Neon, on n'en dépend que par la valeur.
 */
export const follows = pgTable(
  "follows",
  {
    userId: text("user_id").notNull(),
    swimmerIuf: text("swimmer_iuf")
      .notNull()
      .references(() => swimmers.iuf, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Notifications coupées pour ce nageur (le suivi reste : fiche, progression) */
    muted: boolean("muted").notNull().default(false),
    /** Ordre choisi dans Mes nageurs (0 en tête) ; à égalité, ordre alphabétique */
    position: integer("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.swimmerIuf] }),
    index("follows_swimmer").on(t.swimmerIuf),
  ],
);

// ---------------------------------------------------------------------------
// Journal des passages de synchronisation
// ---------------------------------------------------------------------------

/**
 * Archivage reprenable : épreuves LiveFFN (pages de résultats) déjà archivées d'une compétition
 * terminée. Un passage reprend là où le précédent s'est arrêté faute de budget ; les lignes sont
 * effacées au gel. `ffn_event_id = '-'` note une archive terminée sans aucun résultat (retentée
 * plus tard plutôt que figée vide).
 */
export const archivePages = pgTable(
  "archive_pages",
  {
    competitionId: text("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    ffnEventId: text("ffn_event_id").notNull(),
    /** Résultats lus sur la page (0 : page vide ou introuvable) */
    results: integer("results").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.competitionId, t.ffnEventId] })],
);

/** Un passage de synchro : sert à éviter les doublons et, plus tard, aux alertes */
export const syncRuns = pgTable(
  "sync_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** null tant que le passage tourne */
    ok: boolean("ok"),
    trigger: text("trigger"),
    report: jsonb("report"),
  },
  (t) => [index("sync_runs_started").on(t.startedAt)],
);

/**
 * Journal des lectures FFN ratées (LiveFFN, Extranat) : erreurs du client et des parseurs,
 * et « échecs silencieux » (données présentes à la source mais pas exploitées).
 * Une ligne par (source, type, ressource) : les répétitions incrémentent `count`.
 */
export const ffnIssues = pgTable(
  "ffn_issues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** "liveffn" ou "extranat" */
    source: text("source").notNull(),
    /** Code FfnError (NETWORK, HTTP, SOURCE_CHANGED…) ou échec silencieux (ROUND_MISMATCH…) */
    kind: text("kind").notNull(),
    /** Ressource concernée, le plus souvent l'URL lue */
    resource: text("resource").notNull(),
    /** Opération du client ("getResults") ou étape métier ("archive") */
    operation: text("operation"),
    /** Dernier contexte : "sync" (cron) ou "web" (lecture en direct) */
    context: text("context").notNull(),
    /** Dernier message, statut HTTP et détails */
    message: text("message").notNull(),
    status: integer("status"),
    details: jsonb("details"),
    count: integer("count").notNull().default(1),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ffn_issues_key").on(t.source, t.kind, t.resource),
    index("ffn_issues_last_seen").on(t.lastSeenAt),
  ],
);

// ---------------------------------------------------------------------------
// Notifications push
// ---------------------------------------------------------------------------

/** Un appareil abonné aux notifications d'un compte (Web Push) */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("push_subscriptions_endpoint").on(t.endpoint),
    index("push_subscriptions_user").on(t.userId),
  ],
);

/** Notification déjà envoyée à un compte : jamais deux fois la même (clé métier) */
export const pushSent = pgTable(
  "push_sent",
  {
    userId: text("user_id").notNull(),
    key: text("key").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

// ---------------------------------------------------------------------------
// Comptes : niveau d'accès et réglages
// ---------------------------------------------------------------------------

export const ACCOUNT_ROLES = ["classic", "premium", "admin", "superadmin"] as const;
export const SYNC_ALERTS = ["off", "errors", "all"] as const;
/** Profil déclaré à l'inscription : nageur (lié à sa fiche) ou visiteur (parent, supporter…) */
export const ACCOUNT_PROFILES = ["swimmer", "visitor"] as const;

/** Niveau d'un compte et ses réglages ; sans ligne, un compte est « classic » */
export const accountSettings = pgTable("account_settings", {
  userId: text("user_id").primaryKey(),
  role: text("role", { enum: ACCOUNT_ROLES }).notNull().default("classic"),
  /** Notifications de synchro (administrateurs) : aucune, en cas d'erreur, à chaque passage */
  syncAlerts: text("sync_alerts", { enum: SYNC_ALERTS }).notNull().default("errors"),
  /** null tant que le compte n'a pas répondu à la question « êtes-vous nageur ? » */
  profile: text("profile", { enum: ACCOUNT_PROFILES }),
  /** Fiche du nageur quand le compte est celui d'un nageur */
  swimmerIuf: text("swimmer_iuf").references(() => swimmers.iuf, { onDelete: "set null" }),
  /**
   * Choix par type de notification ; un type absent suit le réglage par défaut du profil.
   * Clés `type` pour les nageurs suivis, `self:type` pour la fiche du compte nageur.
   */
  notifications: jsonb("notifications").$type<Record<string, boolean>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
