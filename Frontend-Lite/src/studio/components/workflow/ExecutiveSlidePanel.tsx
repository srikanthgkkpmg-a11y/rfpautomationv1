import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  BarChart3,
  CircleDollarSign,
  Landmark,
  Users,
} from "lucide-react";
import type {
  DraftPricingTable,
  ExecutiveSlidePacket,
  SlidePricing,
  SlidePricingBlock,
  SlidePricingTile,
} from "@/studio/lib/workflow-types";

const TILE_ICONS: Record<string, LucideIcon> = {
  plan: Landmark,
  people: Users,
  assets: BarChart3,
  balance: CircleDollarSign,
  incumbent: ArrowLeftRight,
};

/** In-app preview mirroring the single-slide PPTX layout. */
export function ExecutiveSlidePanel({
  data,
  pricingTable,
}: {
  data: ExecutiveSlidePacket;
  pricingTable?: DraftPricingTable | null;
}) {
  if (!data?.title && !data?.problem_statement) {
    return (
      <div className="rounded-lg border border-dashed border-border/80 px-4 py-10 text-center text-sm text-muted-foreground">
        Executive slide not available yet. Re-run the Draft agent after pricing is approved.
      </div>
    );
  }

  const pricing = pricingTable?.slide_pricing;
  const pillars = (data.solution_pillars ?? []).filter((p) => p.trim()).slice(0, 4);
  const diffs = (data.key_differentiators ?? []).filter((d) => d.trim()).slice(0, 4);
  const half = Math.ceil(diffs.length / 2);

  return (
    <article className="rounded-xl border border-border/60 overflow-hidden shadow-lg bg-[#faf8f5]">
      <header className="bg-gradient-to-r from-[#96151D] to-[#7d1117] border-b-[3px] border-[#C49A3C] px-6 py-3">
        <h2 className="font-serif text-lg font-semibold text-white leading-snug">
          {data.title ?? "Executive Summary"}
        </h2>
        {data.client_name ? (
          <p className="text-[11px] text-[#f0d8da] mt-0.5">Prepared for {data.client_name}</p>
        ) : null}
      </header>

      <div className="p-3.5 grid gap-3 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)] items-start">
        <div className="space-y-3">
          {data.problem_statement?.trim() ? (
            <Card title="Problem Statement">
              <p className="text-[11.5px] leading-relaxed text-foreground/85">
                {data.problem_statement}
              </p>
            </Card>
          ) : null}

          {data.proposed_solution?.trim() || pillars.length > 0 ? (
            <Card title="Proposed Solution">
              {data.proposed_solution?.trim() ? (
                <p className="text-[11.5px] leading-relaxed text-foreground/85 mb-2">
                  {data.proposed_solution}
                </p>
              ) : null}
              <Bullets items={pillars} />
            </Card>
          ) : null}

          {data.company_details?.trim() ? (
            <Card title="Firm Credentials">
              <p className="text-[11.5px] leading-relaxed text-foreground/85">
                {data.company_details}
              </p>
            </Card>
          ) : null}
        </div>

        <div className="space-y-3">
          <PricingCard pricing={pricing} />
          {diffs.length > 0 ? (
            <Card title="Why We Win">
              <div className="grid sm:grid-cols-2 gap-x-6">
                <Bullets items={diffs.slice(0, half)} />
                <Bullets items={diffs.slice(half)} />
              </div>
            </Card>
          ) : null}
        </div>
      </div>

      <p className="text-center text-[9px] tracking-[0.09em] text-muted-foreground/70 pb-3">
        {new Date()
          .toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
          .toUpperCase()}
      </p>
    </article>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border/50 bg-white px-3.5 py-3 shadow-sm">
      <p className="text-[8.5px] uppercase tracking-[0.13em] font-bold text-[#96151D] mb-2">
        {title}
      </p>
      {children}
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2 text-[11px] leading-snug text-foreground/85">
          <span className="text-[#C49A3C] font-bold text-[9px] mt-[3px]">▪</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function PricingCard({ pricing }: { pricing?: SlidePricing }) {
  if (!pricing?.profile?.length && !pricing?.buildup) {
    return (
      <Card title="Proposed Pricing">
        <p className="text-[11.5px] text-muted-foreground">Pricing scenario not yet approved.</p>
      </Card>
    );
  }

  const { profile = [], buildup, fee_basis = [], vanguard = [], vanguard_total } = pricing;

  return (
    <Card title="Proposed Pricing — Computed Fee Detail">
      {profile.length > 0 ? (
        // auto-fit rather than a fixed 5 columns: the drawer is resizable, and fixed
        // columns squeeze the tiles until long values like "Fidelity Investments" spill out.
        <div className="grid gap-1.5 mb-3 grid-cols-[repeat(auto-fit,minmax(96px,1fr))]">
          {profile.map((tile, i) => (
            <ProfileTile key={i} tile={tile} />
          ))}
        </div>
      ) : null}

      {buildup ? (
        <div className="mb-3">
          <p className="text-[8px] uppercase tracking-[0.12em] font-bold text-[#C49A3C] mb-1.5">
            Computed total fee
          </p>
          <div className="flex items-stretch gap-1">
            <BuildupStep block={buildup.list} variant="list" />
            <Operator glyph="−" />
            <BuildupStep block={buildup.discount} variant="discount" />
            <Operator glyph="=" />
            <BuildupStep block={buildup.net} variant="net" />
          </div>
        </div>
      ) : null}

      <div className="grid sm:grid-cols-2 gap-x-7 gap-y-3">
        {fee_basis.length > 0 ? <MiniTable heading="Fee basis" rows={fee_basis} /> : null}
        {vanguard.length > 0 || vanguard_total ? (
          <MiniTable heading="Revenue to Vanguard" rows={vanguard} total={vanguard_total} />
        ) : null}
      </div>
    </Card>
  );
}

function ProfileTile({ tile }: { tile: SlidePricingTile }) {
  const Icon = TILE_ICONS[tile.icon ?? ""] ?? Landmark;
  return (
    <div className="min-w-0 rounded-md border border-[#e9e2d8] bg-gradient-to-b from-white to-[#f4f1eb] px-1.5 py-2 text-center">
      <span className="mx-auto mb-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#96151D]/10">
        <Icon className="h-4 w-4 text-[#96151D]" strokeWidth={1.9} />
      </span>
      <p className="text-[7.5px] uppercase tracking-[0.08em] font-bold text-muted-foreground leading-tight break-words">
        {tile.label}
      </p>
      <p className="text-[12px] font-bold text-foreground mt-1 leading-tight tabular-nums break-words">
        {tile.value}
      </p>
    </div>
  );
}

const STEP_STYLES = {
  list: "bg-[#f4f1eb] border border-[#e9e2d8]",
  discount: "bg-[#fdf4e6] border border-[#f0e2c6]",
  net: "bg-gradient-to-br from-[#96151D] to-[#7d1117]",
} as const;

function BuildupStep({
  block,
  variant,
}: {
  block?: SlidePricingBlock;
  variant: keyof typeof STEP_STYLES;
}) {
  if (!block?.value) return null;
  const isNet = variant === "net";
  return (
    <div className={`flex-1 min-w-0 rounded-md px-2 py-2.5 text-center ${STEP_STYLES[variant]}`}>
      <p
        className={`text-[7.5px] uppercase tracking-[0.1em] font-bold leading-tight ${
          isNet ? "text-[#e8c97a]" : "text-muted-foreground"
        }`}
      >
        {block.label}
      </p>
      <p
        className={`font-bold tabular-nums leading-tight mt-1 ${
          isNet
            ? "text-[16px] sm:text-[21px] text-white"
            : variant === "discount"
              ? "text-[15px] sm:text-[19px] text-[#a3660a]"
              : "text-[15px] sm:text-[19px] text-foreground"
        }`}
      >
        {block.value}
      </p>
      {block.sub ? (
        <p
          className={`text-[8px] mt-1 leading-tight ${
            isNet ? "text-[#f3dcde] font-semibold" : "text-muted-foreground/70"
          }`}
        >
          {block.sub}
        </p>
      ) : null}
    </div>
  );
}

function Operator({ glyph }: { glyph: string }) {
  return (
    <span className="flex w-5 shrink-0 items-center justify-center text-base font-bold text-[#C49A3C]">
      {glyph}
    </span>
  );
}

function MiniTable({
  heading,
  rows,
  total,
}: {
  heading: string;
  rows: string[][];
  total?: string[];
}) {
  return (
    <div>
      <p className="text-[8px] uppercase tracking-[0.12em] font-bold text-[#C49A3C] pb-1 border-b border-border/50">
        {heading}
      </p>
      <table className="w-full">
        <tbody>
          {rows.map(([label, value], i) => (
            <tr key={i}>
              <td className="py-[4px] text-[11px] text-foreground/80">{label}</td>
              <td className="py-[4px] pl-2 text-right text-[11px] font-semibold text-foreground tabular-nums whitespace-nowrap">
                {value}
              </td>
            </tr>
          ))}
          {total ? (
            <tr className="border-t-[1.5px] border-[#5C0F12]">
              <td className="pt-1.5 text-[11.5px] font-bold text-[#5C0F12]">{total[0]}</td>
              <td className="pt-1.5 pl-2 text-right text-[11.5px] font-bold text-[#5C0F12] tabular-nums whitespace-nowrap">
                {total[1]}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
