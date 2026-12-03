import Link from 'next/link'
import React from 'react'
import { FiArrowRight } from 'react-icons/fi'
import { Surface } from '../Surface'
import { CountsBar, CountsText, CoverageBar, E2eStatusPill, RunStrip, dim } from './E2eStatus'
import { areaHref } from '../../src/e2e/client'
import { countsStatus, formatPct, isoSeconds, plural, ranArea, runArea } from '../../src/e2e/results'
import type { E2eCoverageArea, E2eRunSummary } from '../../src/e2e/types'
import { formatRelative } from '../../utils/time'

export const STRIP_RUNS = 30

const label = `text-[11px] font-semibold uppercase tracking-wider ${dim}`

/**
 * One area at a glance: its coverage (automated against required cases), the outcome of
 * the latest run that tested it, and its last runs as a strip. `coverage` is undefined
 * when coverage.json is not published or does not list the area.
 */
export const AreaCard: React.FC<{
    area: string
    coverage: E2eCoverageArea | undefined
    /** index.json's runs, newest first. */
    runs: E2eRunSummary[]
}> = ({ area, coverage, runs }) => {
    const areaRuns = runs.filter((r) => ranArea(r, area))
    const latest = areaRuns[0]
    const latestCounts = latest ? runArea(latest, area) : undefined
    const status = countsStatus(latestCounts)
    const latestAt = latest ? isoSeconds(latest.started_at) : null
    // Without coverage.json, the latest run's own record of the catalog stands in.
    const required = coverage?.required ?? latestCounts?.required ?? 0
    const automated = coverage?.automated ?? latestCounts?.automated ?? 0
    const pctValue = coverage ? coverage.coverage_pct : latestCounts?.coverage_pct ?? null
    const cases = coverage?.cases?.length ?? 0
    const empty = coverage != null && cases === 0
    const href = areaHref(area)

    return (
        <Surface className="flex min-w-0 flex-col p-5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <Link
                        href={href}
                        className="block truncate text-base font-bold text-charcoal-800 dark:text-white hover:text-sapphire-700 dark:hover:text-electric hover:underline"
                    >
                        {coverage?.title || area}
                    </Link>
                    <div className={`mt-0.5 truncate text-[11px] ${dim}`}>
                        {coverage?.prefix && <span className="font-mono">{coverage.prefix}</span>}
                        {coverage?.prefix && ' · '}
                        {coverage ? plural(cases, 'case') : 'not in the catalog'}
                        {coverage && coverage.pending_ship > 0 && ` · ${coverage.pending_ship} pending ship`}
                    </div>
                </div>
                <div className="shrink-0 text-right">
                    <div
                        className={`text-2xl font-extrabold leading-none tracking-tight tabular-nums ${
                            pctValue == null
                                ? 'text-charcoal-400 dark:text-smoke-500'
                                : 'text-sapphire-700 dark:text-electric'
                        }`}
                    >
                        {formatPct(pctValue)}
                    </div>
                    <div className={`mt-1 text-[10px] uppercase tracking-wider ${dim}`}>coverage</div>
                </div>
            </div>
            <CoverageBar className="mt-3" automated={automated} required={required} />
            <div className={`mt-1.5 text-[11px] ${dim}`}>
                {empty
                    ? 'No cases in the catalog yet'
                    : required > 0
                      ? `${automated} of ${required} required cases automated`
                      : 'No required active cases'}
            </div>

            <div className="mt-4 border-t border-smoke-200 dark:border-charcoal-400/40 pt-3">
                <div className="flex items-center justify-between gap-2">
                    <span className={label}>Latest run</span>
                    {latest && status ? (
                        <span className="flex items-center gap-2">
                            {latestAt != null && (
                                <span className={`text-[11px] ${dim}`}>{formatRelative(latestAt)}</span>
                            )}
                            <E2eStatusPill status={status} />
                        </span>
                    ) : (
                        <span className={`text-[11px] ${dim}`}>not run yet</span>
                    )}
                </div>
                <CountsBar className="mt-2.5" counts={latestCounts} />
                <div className="mt-1.5 min-h-[1rem]">
                    {latestCounts ? (
                        <CountsText counts={latestCounts} />
                    ) : (
                        <span className={`text-[11px] ${dim}`}>
                            {empty ? 'Tests come once cases are cataloged' : 'No run has tested this area yet'}
                        </span>
                    )}
                </div>
            </div>

            <div className="mt-4 flex flex-1 flex-col justify-end">
                <RunStrip runs={areaRuns} area={area} slots={STRIP_RUNS} />
                <div className={`mt-1.5 flex items-center justify-between gap-2 text-[11px] ${dim}`}>
                    <span>
                        {areaRuns.length === 0
                            ? 'no runs'
                            : `last ${Math.min(areaRuns.length, STRIP_RUNS)} ${
                                  areaRuns.length === 1 ? 'run' : 'runs'
                              }, oldest to newest`}
                    </span>
                    <Link
                        href={href}
                        className="inline-flex items-center gap-1 font-semibold text-sapphire-700 dark:text-electric hover:underline"
                    >
                        Open
                        <FiArrowRight className="h-3 w-3" aria-hidden />
                    </Link>
                </div>
            </div>
        </Surface>
    )
}

/**
 * An area with no cases in the catalog and no runs: its name, an empty coverage bar and
 * a link, so the areas still to come are listed without a card's worth of empty charts.
 */
export const AreaStub: React.FC<{ area: string; coverage: E2eCoverageArea | undefined }> = ({ area, coverage }) => (
    <Surface className="flex min-w-0 flex-col p-4">
        <Link
            href={areaHref(area)}
            className="truncate text-sm font-bold text-charcoal-800 dark:text-white hover:text-sapphire-700 dark:hover:text-electric hover:underline"
            title={coverage?.title || area}
        >
            {coverage?.title || area}
        </Link>
        <CoverageBar className="mt-3" automated={0} required={0} />
        <div className={`mt-2 flex items-center justify-between gap-2 text-[11px] ${dim}`}>
            <span className="truncate">No cases yet</span>
            <Link
                href={areaHref(area)}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-sapphire-700 dark:text-electric hover:underline"
            >
                Open
                <FiArrowRight className="h-3 w-3" aria-hidden />
            </Link>
        </div>
    </Surface>
)

/** True for an area the catalog lists without cases and no run has tested. */
export const isEmptyArea = (coverage: E2eCoverageArea | undefined, runs: E2eRunSummary[], area: string) =>
    coverage != null && (coverage.cases?.length ?? 0) === 0 && !runs.some((r) => ranArea(r, area))
