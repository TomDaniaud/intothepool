/**
 * Schéma de la base Intothepool.
 *
 * Conventions :
 * - les identifiants FFN stables (IUF, id de compétition, id de structure) sont des clés naturelles ;
 * - les temps sont stockés en centièmes de seconde (entier) : `timeCs` ;
 * - une compétition « figée » ne change plus : elle est servie uniquement depuis la base.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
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
export const structureKindEnum = pgEnum("structure_kind", ["club", "region", "other"]);
export const resultStatusEnum = pgEnum("result_status", ["OK", "DSQ", "DNS", "DNF"]);

// ---------------------------------------------------------------------------
// Référentiel
// ---------------------------------------------------------------------------

/** Clubs et autres structures (sélections régionales…) */
export const structures = pgTable("structures", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  kind: structureKindEnum("kind").notNull().default("club"),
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

/** Épreuves d'une compétition (une ligne par tour : séries, finale…) */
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
    startsAt: timestamp("starts_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("events_competition_ffn_event").on(t.competitionId, t.ffnEventId),
    index("events_competition").on(t.competitionId),
  ],
);

/** Séries d'une épreuve */
export const heats = pgTable(
  "heats",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    number: smallint("number").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("heats_event_number").on(t.eventId, t.number)],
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

/** Résultats individuels */
export const results = pgTable(
  "results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    swimmerIuf: text("swimmer_iuf")
      .notNull()
      .references(() => swimmers.iuf, { onDelete: "cascade" }),
    status: resultStatusEnum("status").notNull().default("OK"),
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
    index("results_swimmer").on(t.swimmerIuf),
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
