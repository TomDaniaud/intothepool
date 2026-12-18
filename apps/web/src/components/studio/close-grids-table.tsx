import { type EventSummary, summarizeEvents } from "@intothepool/studio";
import { useRouter } from "next/navigation";
import { formatTime } from "@/lib/format";
import type { StudioGrid, StudioSwimmer } from "@/lib/studio/types";
import type { History } from "@/lib/studio/use-histories";
import { DataTable } from "./data-table";
import { nextGrid } from "./events-view";
import { EventName, eventText, Hint, signedPercent } from "./parts";

/** Au-delà, la grille n'est pas l'affaire de cette saison */
const CLOSE_PERCENT = 5;

interface Row {
  swimmer: StudioSwimmer;
  event: EventSummary;
  timeCs: number;
  grid: StudioGrid;
  gapPercent: number;
}

/** « Qui est proche d'une qualification ? » : la prochaine grille de chaque nageur et épreuve */
export function CloseGridsTable({ histories, today }: { histories: History[]; today: string }) {
  const router = useRouter();
  const rows: Row[] = histories.flatMap(({ swimmer, races, grids }) =>
    summarizeEvents(races, today).flatMap((event) => {
      // Face au meilleur temps de l'année : un vieux record ne dit pas qui est proche aujourd'hui
      const timeCs = event.recent?.timeCs;
      const grid = timeCs ? nextGrid(grids, event.key, timeCs) : null;
      if (!timeCs || !grid) return [];
      const gapPercent = ((timeCs - grid.timeCs) / timeCs) * 100;
      return gapPercent <= CLOSE_PERCENT ? [{ swimmer, event, timeCs, grid, gapPercent }] : [];
    }),
  );
  return (
    <>
      <DataTable
        name="grilles"
        caption="Temps de qualification proches"
        rows={rows}
        rowKey={(r) => `${r.swimmer.iuf}-${r.event.key}`}
        onOpen={(r) => router.push(`/studio/${r.swimmer.iuf}/epreuve?e=${r.event.key}`)}
        sort={{ id: "gap", dir: "asc" }}
        empty={`Aucune grille à moins de ${CLOSE_PERCENT} %.`}
        columns={[
          { id: "name", label: "Nageur", value: (r) => r.swimmer.name },
          {
            id: "event",
            label: "Épreuve",
            align: "left",
            value: (r) => eventText(r.event),
            cell: (r) => <EventName event={r.event} />,
          },
          {
            id: "gap",
            label: "À gagner",
            value: (r) => r.gapPercent,
            text: (r) => formatTime(r.timeCs - r.grid.timeCs),
            cell: (r) => (
              <>
                <span className="font-semibold">{formatTime(r.timeCs - r.grid.timeCs)}</span>
                <span className="ml-1.5 text-text-muted max-sm:hidden">
                  {signedPercent(r.gapPercent).replace("+", "")}
                </span>
              </>
            ),
          },
          {
            id: "grid",
            label: "Grille",
            align: "left",
            value: (r) => r.grid.label,
            cell: (r) => <span className="text-text-secondary">{r.grid.label}</span>,
          },
          {
            id: "time",
            label: "Meilleur de l'année",
            from: "sm",
            value: (r) => r.timeCs,
            text: (r) => formatTime(r.timeCs),
            cell: (r) => formatTime(r.timeCs),
          },
          {
            id: "target",
            label: "Temps demandé",
            from: "sm",
            value: (r) => r.grid.timeCs,
            text: (r) => formatTime(r.grid.timeCs),
            cell: (r) => formatTime(r.grid.timeCs),
          },
        ]}
      />
      <Hint>
        La grille suivante de chaque épreuve, à moins de {CLOSE_PERCENT} % du meilleur temps des 12
        derniers mois. Les grilles déjà atteintes n'apparaissent pas.
      </Hint>
    </>
  );
}
