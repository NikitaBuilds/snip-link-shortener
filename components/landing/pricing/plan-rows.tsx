import { cn } from "@/lib/utils";

export type PlanRow = { label: string; value: string | null };

/** The feature rows. Both plans list the same labels in the same order. */
export function PlanRows({ rows, tone }: { rows: PlanRow[]; tone: "plain" | "sky" }) {
  const border = tone === "sky" ? "border-[#C9D8EC]" : "border-hairline";
  return (
    <dl className={cn("flex flex-col border-t", border)}>
      {rows.map((row) => (
        <div
          key={row.label}
          className={cn("flex items-baseline justify-between gap-4 border-b py-3.5", border)}
        >
          <dt className="text-[15px]/4.5 text-slate">{row.label}</dt>
          <dd
            className={cn(
              "text-right text-[15px]/4.5",
              row.value === null ? "text-muted" : "text-navy",
              row.value !== null && tone === "sky" && "font-semibold",
            )}
          >
            {row.value ?? (
              <>
                <span aria-hidden>—</span>
                <span className="sr-only">Not included</span>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
