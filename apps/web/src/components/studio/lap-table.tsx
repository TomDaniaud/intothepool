import { compareLaps, type LapComparison, laps, type Swim } from "@intothepool/studio";
import { formatTime } from "@/lib/format";
import { Delta, signedTime } from "./parts";

/**
 * Course portion par portion, face à une référence facultative. La barre montre où se fait l'écart :
 * à droite, du temps perdu ; à gauche, du temps gagné.
 */
export function LapTable({
  swim,
  reference,
  referenceLabel,
}: {
  swim: Swim;
  reference?: Swim | null;
  referenceLabel?: string;
}) {
  const compared = reference ? compareLaps(swim, reference) : [];
  const rows: Array<Partial<LapComparison> & { from: number; to: number; lapCs: number }> =
    compared.length > 0 ? compared : laps(swim);
  if (rows.length === 0) return null;
  const widest = Math.max(1, ...compared.map((c) => Math.abs(c.deltaCs)));
  let cumulative = 0;
  return (
    <table className="w-full text-[0.8125rem] tabular-nums">
      <thead>
        <tr className="text-xs text-text-muted [&>th]:px-2 [&>th]:py-1.5 [&>th]:font-semibold">
          <th scope="col" className="!pl-4 text-left">
            Portion
          </th>
          <th scope="col" className="text-right">
            Temps
          </th>
          {compared.length > 0 ? (
            <>
              <th scope="col" className="text-right">
                {referenceLabel ?? "Référence"}
              </th>
              <th scope="col" className="!pr-4 text-right">
                Écart
              </th>
            </>
          ) : (
            <th scope="col" className="!pr-4 text-right">
              Cumul
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          cumulative += r.lapCs;
          const share = ((r.deltaCs ?? 0) / widest) * 50;
          return (
            <tr key={r.to} className="border-t border-line [&>td]:px-2 [&>td]:py-2">
              <th scope="row" className="py-2 pl-4 text-left font-medium whitespace-nowrap">
                {r.from}–{r.to} m
              </th>
              <td className="text-right font-semibold">{formatTime(r.lapCs)}</td>
              {compared.length > 0 ? (
                <>
                  <td className="text-right text-text-secondary">{formatTime(r.otherCs)}</td>
                  <td className="!pr-4">
                    <span className="flex items-center justify-end gap-2">
                      <span
                        aria-hidden="true"
                        className="relative h-2 w-16 sm:w-20 bg-[linear-gradient(var(--color-line-strong),var(--color-line-strong))] bg-[length:1px_100%] bg-center bg-no-repeat"
                      >
                        <span
                          className={`absolute inset-y-0 rounded-sm ${share > 0 ? "bg-worse-text" : "bg-better-text"}`}
                          style={{
                            left: `${share > 0 ? 50 : 50 + share}%`,
                            width: `${Math.abs(share)}%`,
                          }}
                        />
                      </span>
                      <span className="w-12 text-right">
                        <Delta cs={r.deltaCs ?? 0} />
                      </span>
                    </span>
                  </td>
                </>
              ) : (
                <td className="!pr-4 text-right text-text-secondary">{formatTime(cumulative)}</td>
              )}
            </tr>
          );
        })}
      </tbody>
      {compared.length > 0 && reference ? (
        <tfoot>
          <tr className="border-t border-line-strong font-semibold [&>td]:px-2 [&>td]:py-2">
            <th scope="row" className="py-2 pl-4 text-left">
              Total
            </th>
            <td className="text-right">{formatTime(swim.timeCs)}</td>
            <td className="text-right">{formatTime(reference.timeCs)}</td>
            <td className="!pr-4 text-right">
              <Delta cs={swim.timeCs - reference.timeCs}>
                {signedTime(swim.timeCs - reference.timeCs)}
              </Delta>
            </td>
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}
