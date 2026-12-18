"use client";

import type { ClubRankingRow } from "@intothepool/ffn";
import {
  compareEvents,
  type EventRef,
  eventKey,
  FIRST_RANKING_SEASON,
  groupBy,
  rankingSeasonLabel,
  rankingSeasonOf,
  seasonGains,
} from "@intothepool/studio";
import { useState } from "react";
import Link from "@/components/link";
import { buttonClass, Notice } from "@/components/ui";
import { displayName, formatTime } from "@/lib/format";
import { useClub } from "@/lib/studio/use-club";
import { useStudio } from "./context";
import { type Column, DataTable } from "./data-table";
import {
  Choice,
  Delta,
  EventName,
  eventText,
  Figures,
  Hint,
  Select,
  signedPercent,
  useUrlState,
  ViewTitle,
  WithPanel,
} from "./parts";
import { RelayBuilder } from "./relay-builder";
import { Pending } from "./standing-cell";

type Swim = ClubRankingRow & EventRef;
interface Member {
  iuf: string;
  name: string;
  age: number | null;
  /** Course qui vaut le plus de points */
  best: Swim;
  swims: Swim[];
  /** Meilleur rang français à son âge, toutes épreuves */
  ageRank: number | null;
  /** Gain médian sur la saison d'avant, en % ; null sans épreuve commune dans ce club */
  gainPercent: number | null;
}
interface ClubEvent extends EventRef {
  key: string;
  swims: Swim[];
}

const ordinal = (rank: number, gender: "F" | "M") =>
  rank === 1 ? (gender === "F" ? "1re" : "1er") : `${rank}e`;

/** « Qui nage quoi dans mon club ? » : chaque nageur classé, ou chaque épreuve */
export function ClubView() {
  const { swimmer, clubId, races, followed, today } = useStudio();
  const url = useUrlState();
  const current = rankingSeasonOf(today);
  const asked = url.get("vue");
  const tab = asked === "epreuves" || asked === "relais" ? asked : "nageurs";
  const pool = url.get("bassin") === "50" ? 50 : 25;
  const gender = (url.get("genre") as "F" | "M" | null) ?? swimmer.gender ?? "F";
  // En janvier, personne n'est encore classé : la saison d'avant tant que le nageur n'a pas nagé
  const swum = races.some((r) => rankingSeasonOf(r.date) === current);
  const season = Number(url.get("saison")) || (swum ? current : current - 1);
  const { data, error } = useClub(clubId ? { club: clubId, season, pool, gender } : null);
  // Lue après la saison affichée : elle ne sert qu'à la progression
  const last = useClub(
    clubId && data && tab === "nageurs" ? { club: clubId, season: season - 1, pool, gender } : null,
  );
  const gains = data && last.data ? seasonGains(data.rows, last.data.rows) : null;
  const [open, setOpen] = useState<string | null>(null);

  if (!clubId)
    return (
      <>
        <ViewTitle title="Mon club" />
        <Notice>Le club de {swimmer.name} n'est pas connu du site.</Notice>
      </>
    );

  const swims: Swim[] = (data?.rows ?? [])
    .filter((r) => r.distance >= 50)
    .map((r) => ({ ...r, pool }));
  const members: Member[] = [...groupBy(swims, (s) => s.iuf).values()].map((list) => {
    const sorted = [...list].sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
    const best = sorted[0] as Swim;
    const ranks = list.map((s) => s.ageRank).filter((r) => r !== null);
    return {
      iuf: best.iuf,
      name: displayName(best.lastName, best.firstName),
      age: best.birthYear ? season - best.birthYear : null,
      best,
      swims: sorted,
      ageRank: ranks.length ? Math.min(...ranks) : null,
      gainPercent: gains?.get(best.iuf) ?? null,
    };
  });
  const events: ClubEvent[] = [...groupBy(swims, eventKey).entries()]
    .map(([key, list]) => {
      const { distance, stroke } = list[0] as Swim;
      return {
        key,
        pool,
        distance,
        stroke,
        swims: [...list].sort((a, b) => a.timeCs - b.timeCs),
      } satisfies ClubEvent;
    })
    .sort(compareEvents);
  const known = new Set([swimmer.iuf, ...followed.map((f) => f.iuf)]);
  const member = members.find((m) => m.iuf === open) ?? null;
  const event = events.find((e) => e.key === open) ?? null;
  const top = members.reduce<Member | null>(
    (a, m) => (!a || (m.best.points ?? 0) > (a.best.points ?? 0) ? m : a),
    null,
  );
  const empty = data ? "Aucun nageur classé cette saison." : "Lecture du classement du club…";

  return (
    <WithPanel
      open={member !== null || event !== null}
      title={member?.name ?? (event ? eventText(event) : "")}
      {...(member?.age ? { subtitle: `${member.age} ans` } : {})}
      {...(event ? { subtitle: `${event.swims.length} classés dans le club` } : {})}
      onClose={() => setOpen(null)}
      panel={
        member ? (
          <MemberPanel member={member} gender={gender} />
        ) : event ? (
          <EventPanel event={event} known={known} season={season} />
        ) : null
      }
    >
      <ViewTitle
        title="Mon club"
        aside={
          <Choice
            label="Vue"
            value={tab}
            onChange={(v) => {
              setOpen(null);
              url.set({ vue: v === "nageurs" ? null : v });
            }}
            options={[
              { value: "nageurs", label: "Nageurs" },
              { value: "epreuves", label: "Épreuves" },
              { value: "relais", label: "Relais" },
            ]}
          />
        }
      >
        {swimmer.clubName} : les nageurs classés par la FFN, dès 12 ans, avec leur rang français.
      </ViewTitle>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2">
        {/* Le relais choisit lui-même son bassin et son équipe */}
        {tab !== "relais" ? (
          <>
            <Choice
              label="Genre"
              value={gender}
              onChange={(v) => url.set({ genre: v })}
              options={[
                { value: "F", label: "Dames" },
                { value: "M", label: "Messieurs" },
              ]}
            />
            <Choice
              label="Bassin"
              value={String(pool)}
              onChange={(v) => url.set({ bassin: v })}
              options={[
                { value: "25", label: "25 m" },
                { value: "50", label: "50 m" },
              ]}
            />
          </>
        ) : null}
        <Select
          label="Saison"
          value={String(season)}
          onChange={(v) => url.set({ saison: v })}
          options={Array.from({ length: current - FIRST_RANKING_SEASON + 1 }, (_, i) => ({
            value: String(current - i),
            label: rankingSeasonLabel(current - i),
          }))}
        />
      </div>
      {error ? <Notice tone="warning">{error}.</Notice> : null}
      {top && tab !== "relais" ? (
        <Figures
          items={[
            {
              label: gender === "F" ? "Nageuses classées" : "Nageurs classés",
              value: members.length,
            },
            {
              label: `Meilleure performance : ${top.name}`,
              value: eventText(top.best),
              detail: `${formatTime(top.best.timeCs)} · ${top.best.points ?? "—"} points`,
            },
            {
              label: "Parmi les 100 premiers Français de leur âge",
              value: members.filter((m) => m.ageRank !== null && m.ageRank <= 100).length,
              detail: "dans une épreuve au moins",
            },
          ]}
        />
      ) : null}
      {tab === "relais" ? (
        <ClubRelay club={clubId} season={season} pool={pool} />
      ) : tab === "nageurs" ? (
        <DataTable
          key="nageurs"
          name="club-nageurs"
          caption={`Nageurs classés, ${swimmer.clubName ?? "club"}`}
          rows={members}
          columns={memberColumns(gender, !last.data && !last.error)}
          rowKey={(m) => m.iuf}
          onOpen={(m) => setOpen(m.iuf)}
          selected={open}
          highlight={(m) => known.has(m.iuf)}
          sort={{ id: "points", dir: "desc" }}
          empty={empty}
        />
      ) : (
        <DataTable
          key="epreuves"
          name="club-epreuves"
          caption={`Épreuves nagées, ${swimmer.clubName ?? "club"}`}
          rows={events}
          columns={EVENT_COLUMNS}
          rowKey={(e) => e.key}
          onOpen={(e) => setOpen(e.key)}
          selected={open}
          empty={empty}
        />
      )}
      {tab === "relais" ? null : (
        <Hint>
          Saison {rankingSeasonLabel(season)}. En vert, plus rapide que la saison d'avant. Le rang «
          à son âge » s'arrête à l'âge où la FFN ne classe plus par année ; le rang tous âges reste
          dans le détail de chaque nageur.
        </Hint>
      )}
    </WithPanel>
  );
}

/** Le relais le plus rapide du club, avec les temps de la saison */
function ClubRelay({ club, season, pool }: { club: string; season: number; pool: 25 | 50 }) {
  const women = useClub({ club, season, pool, gender: "F" });
  const men = useClub({ club, season, pool, gender: "M" });
  const error = women.error ?? men.error;
  if (error) return <Notice tone="warning">{error}.</Notice>;
  if (!women.data || !men.data) return <Hint>Lecture du classement du club…</Hint>;
  const swimmers = [
    { gender: "F" as const, rows: women.data.rows },
    { gender: "M" as const, rows: men.data.rows },
  ].flatMap(({ gender, rows }) =>
    [...groupBy(rows, (r) => r.iuf).entries()].map(([iuf, list]) => {
      const { lastName, firstName } = list[0] as ClubRankingRow;
      return {
        iuf,
        name: displayName(lastName, firstName),
        gender,
        races: list.map((r) => ({ ...r, pool })),
      };
    }),
  );
  return <RelayBuilder swimmers={swimmers} />;
}

const memberColumns = (gender: "F" | "M", waiting: boolean): Column<Member>[] => [
  { id: "name", label: "Nageur", value: (m) => m.name },
  { id: "age", label: "Âge", from: "sm", value: (m) => m.age },
  {
    id: "event",
    label: "Meilleure épreuve",
    align: "left",
    value: (m) => eventText(m.best),
    cell: (m) => <EventName event={m.best} pool={false} />,
  },
  {
    id: "time",
    label: "Temps",
    from: "sm",
    value: (m) => m.best.timeCs,
    text: (m) => formatTime(m.best.timeCs),
    cell: (m) => <span className="font-semibold">{formatTime(m.best.timeCs)}</span>,
  },
  { id: "points", label: "Points", first: "desc", value: (m) => m.best.points },
  {
    id: "rank",
    label: "Rang à son âge",
    hint: "Son meilleur rang français à son âge, toutes épreuves de ce bassin",
    value: (m) => m.ageRank,
    cell: (m) => (m.ageRank ? ordinal(m.ageRank, gender) : "—"),
  },
  {
    id: "gain",
    label: "Progression",
    hint: "Écart médian face à la saison d'avant, sur les épreuves nagées les deux fois pour ce club",
    value: (m) => (m.gainPercent === null ? null : -m.gainPercent),
    text: (m) => (m.gainPercent === null ? null : signedPercent(-m.gainPercent)),
    cell: (m) =>
      waiting ? (
        <Pending />
      ) : (
        <Delta cs={m.gainPercent === null ? null : -m.gainPercent}>
          {m.gainPercent === null ? "—" : signedPercent(-m.gainPercent)}
        </Delta>
      ),
  },
  {
    id: "count",
    label: "Épreuves",
    first: "desc",
    from: "lg",
    value: (m) => m.swims.length,
  },
];

const EVENT_COLUMNS: Column<ClubEvent>[] = [
  {
    id: "event",
    label: "Épreuve",
    value: (e) => `${e.stroke}-${String(e.distance).padStart(4, "0")}`,
    text: eventText,
    cell: (e) => <EventName event={e} pool={false} />,
  },
  {
    id: "first",
    label: "Meilleur",
    value: (e) => e.swims[0]?.timeCs ?? null,
    text: (e) => formatTime(e.swims[0]?.timeCs ?? null),
    cell: (e) => <span className="font-semibold">{formatTime(e.swims[0]?.timeCs ?? null)}</span>,
  },
  {
    id: "who",
    label: "Par",
    align: "left",
    value: (e) => {
      const s = e.swims[0];
      return s ? displayName(s.lastName, s.firstName) : null;
    },
  },
  {
    id: "fourth",
    label: "4e temps",
    hint: "La densité du club : le temps de son quatrième nageur, de quoi faire un relais",
    from: "sm",
    value: (e) => e.swims[3]?.timeCs ?? null,
    text: (e) => formatTime(e.swims[3]?.timeCs ?? null),
    cell: (e) => (e.swims[3] ? formatTime(e.swims[3].timeCs) : "—"),
  },
  { id: "count", label: "Nageurs", first: "desc", from: "sm", value: (e) => e.swims.length },
];

/** Toutes les épreuves d'un nageur du club */
function MemberPanel({ member, gender }: { member: Member; gender: "F" | "M" }) {
  const { swimmer } = useStudio();
  return (
    <div className="pb-6">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Épreuves de {member.name}</caption>
        <thead>
          <tr className="text-xs text-text-muted">
            <th className="px-4 py-2 text-left font-semibold">Épreuve</th>
            <th className="py-2 text-right font-semibold">Temps</th>
            <th className="py-2 pl-3 text-right font-semibold">À son âge</th>
            <th className="py-2 pr-4 pl-3 text-right font-semibold">Tous âges</th>
          </tr>
        </thead>
        <tbody>
          {member.swims.map((s) => (
            <tr key={eventKey(s)} className="border-t border-line">
              <td className="px-4 py-2">
                <EventName event={s} pool={false} />
              </td>
              <td className="py-2 text-right font-semibold">{formatTime(s.timeCs)}</td>
              <td className="py-2 pl-3 text-right">
                {s.ageRank ? ordinal(s.ageRank, gender) : "—"}
              </td>
              <td className="py-2 pr-4 pl-3 text-right text-text-muted">
                {s.rank ? ordinal(s.rank, gender) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="grid gap-2 px-4 pt-5">
        {member.iuf !== swimmer.iuf ? (
          <Link
            className={buttonClass()}
            href={`/studio/${swimmer.iuf}/comparer?avec=${member.iuf}`}
          >
            Comparer
          </Link>
        ) : null}
        <Link className={buttonClass("secondary")} href={`/studio/${member.iuf}`}>
          Ouvrir dans le studio
        </Link>
      </div>
    </div>
  );
}

/** Classement interne du club dans une épreuve */
function EventPanel({
  event,
  known,
  season,
}: {
  event: ClubEvent;
  known: Set<string>;
  season: number;
}) {
  return (
    <ol className="pb-6 text-sm tabular-nums">
      {event.swims.map((s) => (
        <li key={s.iuf} className="border-t border-line first:border-t-0">
          <Link
            href={`/studio/${s.iuf}/epreuve?e=${event.key}`}
            className={`flex min-h-11 items-center gap-3 px-4 hover:bg-tile-soft ${known.has(s.iuf) ? "bg-tile-soft font-semibold" : ""}`}
          >
            <span className="w-6 shrink-0 text-right text-text-muted">
              {1 + event.swims.filter((o) => o.timeCs < s.timeCs).length}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {displayName(s.lastName, s.firstName)}{" "}
              <span className="text-xs font-normal text-text-muted">
                {s.birthYear ? `${season - s.birthYear} ans` : ""}
              </span>
            </span>
            <span className="font-semibold">{formatTime(s.timeCs)}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
