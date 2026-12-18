import { rankingSeasonLabel, rankingSeasonPeriod, type SeasonSummary } from "@intothepool/studio";
import { formatTime } from "@/lib/format";
import { type Column, DataTable } from "./data-table";
import { BlockTitle, Delta, EventName, eventText, Hint, signedPercent, signedTime } from "./parts";

const Gain = ({ percent }: { percent: number | null }) => (
  <Delta cs={percent === null ? null : -percent}>
    {percent === null ? null : signedPercent(-percent)}
  </Delta>
);

/** « Quelle a été ma meilleure saison ? » : une ligne par saison, toutes épreuves confondues */
export function SeasonsTable({
  seasons,
  open,
  onOpen,
}: {
  seasons: SeasonSummary[];
  open: number | null;
  onOpen: (season: number) => void;
}) {
  return (
    <>
      <DataTable
        name="saisons"
        caption="Bilan de chaque saison"
        rows={seasons}
        columns={COLUMNS}
        rowKey={(s) => String(s.season)}
        onOpen={(s) => onOpen(s.season)}
        selected={open === null ? null : String(open)}
        empty="Aucune course."
      />
      <Hint>
        Progression : gain médian sur la saison d'avant, dans les épreuves nagées les deux années.
        En vert, plus rapide. Touchez une saison pour voir le détail.
      </Hint>
    </>
  );
}

const COLUMNS: Column<SeasonSummary>[] = [
  {
    id: "season",
    label: "Saison",
    first: "desc",
    value: (s) => s.season,
    text: (s) => rankingSeasonLabel(s.season),
    cell: (s) => (
      <>
        {rankingSeasonLabel(s.season)}
        {s.age !== null ? (
          <span className="ml-1.5 text-text-muted max-sm:ml-0 max-sm:block max-sm:text-xs">
            {s.age} ans
          </span>
        ) : null}
      </>
    ),
  },
  {
    id: "gain",
    label: "Progression",
    hint: "Gain médian sur la saison d'avant, épreuves communes",
    value: (s) => (s.gainPercent === null ? null : -s.gainPercent),
    text: (s) => (s.gainPercent === null ? null : signedPercent(-s.gainPercent)),
    cell: (s) => <Gain percent={s.gainPercent} />,
  },
  {
    id: "records",
    label: "Records",
    hint: "Records personnels battus, premières courses exclues",
    first: "desc",
    value: (s) => s.records,
  },
  { id: "count", label: "Courses", first: "desc", from: "sm", value: (s) => s.count },
  {
    id: "days",
    label: "Jours de course",
    first: "desc",
    from: "lg",
    optional: true,
    value: (s) => s.days,
  },
  {
    id: "events",
    label: "Épreuves",
    first: "desc",
    from: "lg",
    value: (s) => s.events.length,
  },
  {
    id: "points",
    label: "Points",
    hint: "Course la mieux cotée de la saison",
    first: "desc",
    value: (s) => s.top?.points ?? null,
  },
  {
    id: "top",
    label: "Meilleure course",
    from: "sm",
    value: (s) => (s.top ? eventText(s.top) : null),
    text: (s) => (s.top ? `${eventText(s.top)} ${formatTime(s.top.timeCs)}` : null),
    cell: (s) =>
      s.top ? (
        <>
          <EventName event={s.top} /> <span className="ml-2">{formatTime(s.top.timeCs)}</span>
        </>
      ) : (
        "—"
      ),
  },
];

/** Une saison, épreuve par épreuve, face à la saison d'avant */
export function SeasonPanel({ season }: { season: SeasonSummary }) {
  return (
    <div className="pb-6">
      <p className="px-4 pt-1 pb-3 text-sm text-text-secondary">
        {season.count} courses en {season.days} jours, {rankingSeasonPeriod(season.season)}.
      </p>
      <BlockTitle aside="écart à la saison d'avant">Meilleurs temps</BlockTitle>
      <table className="w-full text-[0.8125rem] tabular-nums">
        <tbody>
          {season.events.map(({ best, gainCs, record }) => (
            <tr key={`${best.pool}-${eventText(best)}`} className="border-t border-line">
              <th scope="row" className="py-2 pl-4 text-left font-medium">
                <EventName event={best} />
                {record ? (
                  <span className="ml-2 text-xs font-semibold text-better-text">record</span>
                ) : null}
              </th>
              <td className="px-2 py-2 text-right font-semibold">{formatTime(best.timeCs)}</td>
              <td className="w-20 py-2 pr-4 text-right">
                <Delta cs={gainCs === null ? null : -gainCs}>
                  {gainCs === null ? null : signedTime(-gainCs)}
                </Delta>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
