import { Fragment, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileStack,
  HelpCircle,
  Landmark,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ResearchBrief, ResearchFinding, ResearchNewsItem, WebResearchMeta, WebResearchSource } from "@/studio/lib/workflow-types";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/studio/components/ui/collapsible";

export function ResearchOutputPanel({ data }: { data: ResearchBrief }) {
  const cls = data.rfp_classification ?? {};
  const dealType = cls.deal_type ?? "";
  const company = data.company_name?.trim() || "Prospect";

  const hasFinancial = (data.financial_signals ?? []).some(isFound);
  const hasNews = (data.recent_news ?? []).length > 0;
  const hasRisks = (data.key_risks ?? []).length > 0;
  const hasOpportunities = (data.key_opportunities ?? []).length > 0;
  const hasWinThemes = (data.win_themes ?? []).length > 0;
  const hasSummary = !!data.summary?.trim();
  const hasResearch =
    hasSummary || hasFinancial || hasNews || hasRisks || hasOpportunities || hasWinThemes;
  const hasSimilar = (data.similar_rfps ?? []).length > 0;

  const qa = data.research_qa ?? [];
  const revision = data.revision_notes;
  const applied = revision?.applied ?? [];
  const issues = revision?.issues ?? [];

  return (
    <article className="space-y-5 text-sm leading-relaxed text-foreground">

      {/* Header */}
      <header className="pb-3 border-b border-border/40">
        <h3 className="font-serif text-lg font-semibold tracking-tight">{company}</h3>
        {dealType && dealType !== "unknown" && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Chip variant="primary">{dealType.replace(/_/g, " ")}</Chip>
          </div>
        )}
      </header>

      {/* Answers to reviewer questions — these do not alter the brief */}
      {qa.length > 0 && (
        <FactsPanel icon={HelpCircle} title="Your questions">
          <div className="space-y-3">
            {qa.map((entry, i) => (
              <div key={i} className="rounded-lg border border-primary/15 bg-primary/[0.03] px-3 py-2.5">
                <p className="text-[13px] font-medium text-foreground">{entry.question}</p>
                <p className="mt-1.5 text-[13px] leading-[1.65] text-foreground/90">{entry.answer}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {entry.confidence && (
                    <Chip variant={entry.confidence === "high" ? "emerald" : entry.confidence === "low" ? "amber" : "muted"}>
                      {entry.confidence} confidence
                    </Chip>
                  )}
                  <Chip variant="muted">{entry.grounded ? "web-checked" : "from brief"}</Chip>
                  {entry.basis && (
                    <span className="text-[11px] text-muted-foreground">{entry.basis}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </FactsPanel>
      )}

      {/* What the last revision actually did — and what it could not */}
      {(applied.length > 0 || issues.length > 0) && (
        <FactsPanel icon={RefreshCw} title="Last revision">
          <div className="space-y-2.5">
            {applied.length > 0 && (
              <ul className="space-y-1">
                {applied.map((change, i) => (
                  <li key={i} className="flex gap-2 text-[12px] text-foreground/85">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{change}</span>
                  </li>
                ))}
              </ul>
            )}
            {issues.length > 0 && (
              <ul className="space-y-1 border-t border-border/40 pt-2.5">
                {issues.map((issue, i) => (
                  <li key={i} className="flex gap-2 text-[12px] text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{issue}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </FactsPanel>
      )}

      {/* Business profile — compact */}
      <FactsPanel icon={Building2} title="Business profile">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <FactCell icon={Layers} label="Industry" f={data.industry} />
          <FactCell icon={MapPin} label="Headquarters" f={data.headquarters} />
          <FactCell icon={Users} label="Company size" f={data.company_size} />
          <FactCell icon={Landmark} label="Ownership" f={data.ownership} />
        </div>
      </FactsPanel>

      {/* RFP details */}
      <FactsPanel icon={FileStack} title="RFP details">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
          <FactCell icon={Users} label="Participants" f={data.plan_participants} accent />
          <FactCell icon={Wallet} label="Plan assets" f={data.plan_assets} accent />
          <FactCell icon={Layers} label="Plan type" f={data.plan_type} />
          <FactCell icon={TrendingUp} label="Avg balance" f={data.avg_participant_balance} />
        </div>
      </FactsPanel>

      {/* Research details */}
      {hasResearch && (
        <FactsPanel icon={Search} title="Research details">
          {data.web_research_meta && (
            <WebResearchBar meta={data.web_research_meta} className="mb-3" />
          )}
          <div className="space-y-0 divide-y divide-border/50">

            {hasSummary && (
              <ResearchBlock title="Executive summary" icon={Sparkles} lead>
                <p className="text-[13px] leading-[1.7] text-foreground/95">{data.summary}</p>
              </ResearchBlock>
            )}

            {hasFinancial && (
              <ResearchBlock title="Financial & growth signals">
                <div className="space-y-4 text-[13px] leading-[1.75] text-foreground/90">
                  {(data.financial_signals ?? []).filter(isFound).map((f, i) => (
                    <FindingParagraph key={i} f={f} />
                  ))}
                </div>
              </ResearchBlock>
            )}

            {hasNews && (
              <ResearchBlock title="Recent developments">
                <div className="space-y-5 text-[13px] leading-[1.75] text-foreground/90">
                  {(data.recent_news ?? []).map((item, i) => (
                    <NewsBlock
                      key={i}
                      item={item}
                      webSources={collectWebSources(data.web_research_meta)}
                    />
                  ))}
                </div>
              </ResearchBlock>
            )}

            {(hasRisks || hasOpportunities) && (
              <ResearchBlock title="Strategic assessment">
                {hasRisks && (
                  <AssessmentList label="Risks to manage" items={data.key_risks ?? []} accent="amber" />
                )}
                {hasOpportunities && (
                  <AssessmentList
                    label="Opportunities to pursue"
                    items={data.key_opportunities ?? []}
                    accent="emerald"
                    className={hasRisks ? "mt-4" : ""}
                  />
                )}
              </ResearchBlock>
            )}

            {hasWinThemes && (
              <ResearchBlock title="Win themes" icon={Target}>
                <div className="space-y-2">
                  {(data.win_themes ?? []).map((theme, i) => (
                    <div
                      key={i}
                      className="flex gap-2.5 rounded-md border border-primary/20 bg-primary/[0.04] px-3 py-2"
                    >
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[9px] font-bold text-primary">
                        {i + 1}
                      </span>
                      <p className="text-[13px] leading-[1.65] text-foreground/90">{theme}</p>
                    </div>
                  ))}
                </div>
              </ResearchBlock>
            )}
          </div>
        </FactsPanel>
      )}

      {hasSimilar && (
        <Section title="Comparable engagements">
          {(data.similar_rfps ?? []).map((m, i) => (
            <p key={i} className="text-[13px] text-foreground/85">
              <span className="font-medium">{m.record_id}</span>
              {m.outcome ? ` · ${m.outcome}` : ""} — {m.match_reason}
            </p>
          ))}
        </Section>
      )}
    </article>
  );
}

// ── Compact fact panels ───────────────────────────────────────────────────────

const PANEL_THEME = {
  border: "border-primary/20",
  header: "bg-gradient-to-r from-primary/[0.06] to-transparent",
  headerBorder: "border-primary/15",
  accent: "border-l-primary/70",
  icon: "text-primary",
  iconBg: "bg-primary/10",
} as const;

function FactsPanel({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) {
  const theme = PANEL_THEME;

  return (
    <div
      className={`rounded-xl border ${theme.border} bg-card shadow-[var(--shadow-card)] overflow-hidden`}
    >
      <div
        className={`flex items-center gap-2.5 px-3 py-2 border-b ${theme.headerBorder} border-l-[3px] ${theme.accent} ${theme.header}`}
      >
        <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${theme.iconBg}`}>
          <Icon className={`h-3.5 w-3.5 ${theme.icon}`} />
        </div>
        <span className="text-[11px] uppercase tracking-[0.08em] font-semibold text-foreground/80">
          {title}
        </span>
      </div>
      <div className="p-2.5 bg-gradient-to-b from-muted/20 to-transparent">{children}</div>
    </div>
  );
}

function FactCell({
  icon: Icon,
  label,
  f,
  accent = false,
}: {
  icon: LucideIcon;
  label: string;
  f?: ResearchFinding;
  accent?: boolean;
}) {
  const found = isFound(f);
  const missing = !found;

  return (
    <div
      className={`rounded-lg border px-2.5 py-2 min-w-0 transition-colors ${
        accent && found
          ? "border-primary/30 bg-primary/[0.04] hover:bg-primary/[0.06]"
          : found
            ? "border-border/70 bg-background hover:border-border hover:bg-card"
            : "border-dashed border-border/50 bg-muted/20"
      }`}
    >
      <div className="flex items-center gap-1.5 mb-1">
        <Icon
          className={`h-3 w-3 shrink-0 ${
            accent && found ? "text-primary/80" : missing ? "text-muted-foreground/40" : "text-muted-foreground"
          }`}
        />
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
          {label}
        </span>
      </div>
      {found ? (
        <p
          className={`font-semibold leading-relaxed break-words whitespace-normal ${
            accent ? "text-sm text-foreground tabular-nums" : "text-xs text-foreground/95"
          }`}
        >
          {f!.value}
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground/50 italic">Not found</p>
      )}
    </div>
  );
}

// ── Research blocks ───────────────────────────────────────────────────────────

function isFound(f?: ResearchFinding): boolean {
  return !!f && f.status !== "not_found" && !!f.value && f.value !== "Not found";
}

const CHIP_STYLES = {
  primary: "border-primary/20 bg-primary/8 text-primary",
  rose: "border-rose-500/20 bg-rose-500/8 text-rose-700 dark:text-rose-400",
  amber: "border-amber-500/20 bg-amber-500/8 text-amber-700 dark:text-amber-400",
  emerald: "border-emerald-500/20 bg-emerald-500/8 text-emerald-700 dark:text-emerald-400",
  muted: "border-border/50 bg-muted/25 text-muted-foreground",
} as const;

function Chip({ children, variant = "muted" }: { children: React.ReactNode; variant?: keyof typeof CHIP_STYLES }) {
  return (
    <span className={`inline-flex rounded-full border px-2 py-px text-[9px] uppercase tracking-wider font-semibold ${CHIP_STYLES[variant]}`}>
      {children}
    </span>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground font-semibold">
        {title}
      </h4>
      {children}
    </section>
  );
}

function ResearchBlock({
  title,
  icon: Icon,
  lead = false,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  lead?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="py-4 first:pt-0">
      <div className="mb-2.5 flex items-center gap-2">
        {Icon && (
          <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/10">
            <Icon className="h-3 w-3 text-primary/80" />
          </span>
        )}
        <h5 className="text-[11px] uppercase tracking-[0.08em] font-semibold text-foreground/75">
          {title}
        </h5>
      </div>
      <div
        className={
          lead
            ? "rounded-lg border border-primary/15 bg-primary/[0.04] px-3.5 py-3"
            : undefined
        }
      >
        {children}
      </div>
    </div>
  );
}

function FindingParagraph({ f }: { f: ResearchFinding }) {
  return (
    <p className="text-foreground/90">
      {f.value}
      <InlineCitation
        source={f.source}
        date={f.source_date}
        url={f.url}
        origin={f.source_origin}
        citationStatus={f.citation_status}
      />
    </p>
  );
}

function normalizeDomain(input: string): string {
  return input
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split("/")[0]
    .split("?")[0]
    .toLowerCase()
    .trim();
}

function parseSourceTokens(source: string): string[] {
  return source
    .split(/[,;|]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function collectWebSources(meta?: WebResearchMeta): WebResearchSource[] {
  if (!meta) return [];
  const seen = new Set<string>();
  const out: WebResearchSource[] = [];
  const add = (src: WebResearchSource) => {
    const url = src.url?.trim();
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push(src);
  };
  for (const src of meta.web_sources ?? []) add(src);
  for (const detail of meta.search_details ?? []) {
    for (const src of detail.sources ?? []) add(src);
  }
  return out;
}

function buildWebSourceIndex(sources: WebResearchSource[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const src of sources) {
    const url = src.url?.trim();
    if (!url) continue;
    const domain = normalizeDomain(url);
    if (domain && !index.has(domain)) index.set(domain, url);
    const title = src.title?.trim();
    if (title) {
      const titleDomain = normalizeDomain(title);
      if (titleDomain && !index.has(titleDomain)) index.set(titleDomain, url);
    }
  }
  return index;
}

function resolveSourceUrl(token: string, index: Map<string, string>): string | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const domain = normalizeDomain(trimmed);
  const exact = index.get(domain);
  if (exact) return exact;

  for (const [key, url] of index) {
    if (key.includes(domain) || domain.includes(key)) return url;
  }

  if (/^[a-z0-9][-a-z0-9.]+\.[a-z]{2,}$/i.test(domain)) {
    return `https://${domain}`;
  }
  return null;
}

function NewsSourceLink({ label, url }: { label: string; url: string | null }) {
  if (!url) {
    return <span className="text-[11px] text-muted-foreground/70">{label}</span>;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-0.5 text-[11px] text-primary/80 hover:text-primary hover:underline"
      onClick={(e) => e.stopPropagation()}
    >
      {label}
      <ExternalLink className="h-2.5 w-2.5" />
    </a>
  );
}

function NewsBlock({
  item,
  webSources = [],
}: {
  item: ResearchNewsItem;
  webSources?: WebResearchSource[];
}) {
  const sourceIndex = useMemo(() => buildWebSourceIndex(webSources), [webSources]);
  const primaryUrl = item.url?.trim() || null;
  const sourceTokens = item.source ? parseSourceTokens(item.source) : [];
  const resolvedTokens = sourceTokens.map((token) => ({
    token,
    url: resolveSourceUrl(token, sourceIndex),
  }));
  const showSourceLine = Boolean(primaryUrl || resolvedTokens.length > 0);

  return (
    <div>
      <p className="text-foreground/90">
        <span className="font-semibold text-foreground">{item.headline}</span>
        {item.date ? (
          <span className="font-normal text-muted-foreground"> ({item.date})</span>
        ) : null}
      </p>
      {item.relevance && (
        <p className="mt-1.5 text-foreground/85">{item.relevance}</p>
      )}
      {showSourceLine && (
        <p className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5">
          <span className="inline-flex rounded px-1 py-px text-[9px] font-semibold uppercase tracking-wide bg-sky-500/10 text-sky-700 border border-sky-500/20">
            Web
          </span>
          {primaryUrl ? (
            <NewsSourceLink
              url={primaryUrl}
              label={item.source?.trim() || "Source"}
            />
          ) : (
            resolvedTokens.map(({ token, url }, i) => (
              <Fragment key={`${token}-${i}`}>
                {i > 0 && <span className="text-[11px] text-muted-foreground/50">,</span>}
                <NewsSourceLink url={url} label={token} />
              </Fragment>
            ))
          )}
        </p>
      )}
    </div>
  );
}

function InlineCitation({
  source,
  date,
  url,
  origin,
  citationStatus,
}: {
  source?: string;
  date?: string;
  url?: string;
  origin?: string;
  citationStatus?: "verified" | "unverified" | "";
}) {
  const label = [source, date].filter(Boolean).join(" · ");
  if (!label && !url) return null;

  const badge =
    origin === "web" || url ? (
      <span className="mr-1 inline-flex rounded px-1 py-px text-[9px] font-semibold uppercase tracking-wide bg-sky-500/10 text-sky-700 border border-sky-500/20">
        Web
      </span>
    ) : origin === "rfp" ? (
      <span className="mr-1 inline-flex rounded px-1 py-px text-[9px] font-semibold uppercase tracking-wide bg-muted text-muted-foreground border border-border/60">
        RFP
      </span>
    ) : null;

  if (url) {
    return (
      <span className="text-[12px] text-muted-foreground">
        {" "}
        {badge}(
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary/80 hover:text-primary hover:underline inline-flex items-center gap-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          {label || "source"}
          <ExternalLink className="h-2.5 w-2.5 inline" />
        </a>
        )
      </span>
    );
  }
  return (
    <span className="text-[12px] text-muted-foreground">
      {" "}
      {badge}({label})
    </span>
  );
}

function WebResearchBar({ meta, className = "" }: { meta: WebResearchMeta; className?: string }) {
  const [open, setOpen] = useState(false);
  const enabled = meta.web_search_enabled !== false;
  const searchDetails = meta.search_details ?? [];
  const webSources = meta.web_sources ?? [];
  const searchSummaries = meta.search_summaries ?? [];
  const hasSourceLinks =
    searchDetails.some((d) => (d.sources ?? []).length > 0) || webSources.length > 0;
  const hasDetails = hasSourceLinks || searchSummaries.length > 0;

  return (
    <Collapsible open={open} onOpenChange={setOpen} className={className}>
      <div className="rounded-lg border border-sky-500/20 bg-sky-500/[0.04] text-[11px] overflow-hidden">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left hover:bg-sky-500/[0.06] transition-colors"
            aria-expanded={open}
          >
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-sky-800 dark:text-sky-400">
                {enabled ? "Web research active" : "Web research off"}
              </span>
              {hasDetails && (
                <span className="text-[10px] text-muted-foreground/80">
                  {open ? "Hide sources" : "Show sources"}
                </span>
              )}
            </div>
            {hasDetails && (
              <ChevronDown
                className={`mt-0.5 h-4 w-4 shrink-0 text-sky-700/70 transition-transform duration-200 ${
                  open ? "rotate-180" : ""
                }`}
              />
            )}
          </button>
        </CollapsibleTrigger>

        {hasDetails && (
          <CollapsibleContent className="border-t border-sky-500/15 px-3 pb-2 pt-2">
            {!hasSourceLinks && searchSummaries.length > 0 && (
              <p className="text-[10px] text-muted-foreground/80 leading-snug">
                {searchSummaries.join(" · ")}
              </p>
            )}
            {hasSourceLinks && (
              <div className="space-y-2">
                {searchDetails.length > 0
                  ? searchDetails.map((search) => (
                      <WebSearchGroup key={search.label} search={search} />
                    ))
                  : (
                    <WebSourceLinkList sources={webSources} />
                  )}
              </div>
            )}
          </CollapsibleContent>
        )}
      </div>
    </Collapsible>
  );
}

function WebSearchGroup({ search }: { search: { label: string; status?: string; source_count?: number; sources?: WebResearchSource[] } }) {
  const items = search.sources ?? [];
  if (items.length === 0) {
    return (
      <p className="text-[10px] text-muted-foreground/75 leading-snug">
        {search.label}: no linked sources
      </p>
    );
  }
  return (
    <div>
      <p className="text-[10px] font-medium text-sky-900/80 dark:text-sky-300/90 mb-1">
        {search.label}
        {search.source_count != null ? ` · ${search.source_count} source${search.source_count === 1 ? "" : "s"}` : ""}
      </p>
      <WebSourceLinkList sources={items} compact />
    </div>
  );
}

function WebSourceLinkList({ sources, compact = false }: { sources: WebResearchSource[]; compact?: boolean }) {
  return (
    <ul className={`flex flex-wrap gap-1.5 ${compact ? "" : "mt-1"}`}>
      {sources.map((src) => (
        <li key={src.url}>
          <a
            href={src.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-sky-500/25 bg-background/80 px-2 py-1 text-[10px] font-medium text-sky-800 hover:text-sky-950 hover:border-sky-500/45 hover:bg-sky-50/80 transition-colors"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="max-w-[220px] truncate">{src.title || src.url}</span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function AssessmentList({
  label,
  items,
  accent,
  className = "",
}: {
  label: string;
  items: string[];
  accent: "amber" | "emerald";
  className?: string;
}) {
  const border = accent === "amber" ? "border-amber-400/40" : "border-emerald-400/40";
  return (
    <div className={className}>
      <h6 className="mb-1.5 text-[11px] font-medium text-foreground/85">{label}</h6>
      <ul className="space-y-2.5 list-none pl-0">
        {items.map((item, i) => (
          <li key={i} className={`border-l-2 ${border} pl-2.5 text-[13px] text-foreground/85 leading-[1.65]`}>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
