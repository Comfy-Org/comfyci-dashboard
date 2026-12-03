import Link from 'next/link'
import { useRouter } from 'next/router'
import React from 'react'
import { FetchError } from '../../components/FetchError'
import { StatCard } from '../../components/StatsDashboard'
import { Surface } from '../../components/Surface'
import { AreaCard, AreaStub, STRIP_RUNS, isEmptyArea } from '../../components/e2e/AreaCard'
import { E2eEmpty } from '../../components/e2e/E2eEmpty'
import { E2eFreshness } from '../../components/e2e/E2eFreshness'
import {
    CountsBar,
    CountsText,
    CoverageBar,
    FilterPills,
    STATUS_META,
    StatusLegend,
    dim,
} from '../../components/e2e/E2eStatus'
import { PassRateKey, RunHistoryChart } from '../../components/e2e/RunHistoryChart'
import { RunLauncher } from '../../components/e2e/RunLauncher'
import { RunNowButton } from '../../components/e2e/RunNow'
import { ReleaseSignoffs, RunsTable } from '../../components/e2e/RunsTable'
import { SectionHead, SectionSkeleton } from '../../components/frontend/SectionState'
import { isAreaId, isE2eRunId, runHref, schemaProblem, useE2eCoverage, useE2eIndex } from '../../src/e2e/client'
import {
    areaIds,
    coverageArea,
    formatPct,
    indexRuns,
    isoSeconds,
    passRate,
    plural,
    ranArea,
    runSeconds,
    selectionLabel,
    sumCounts,
    triggerLabel,
} from '../../src/e2e/results'
import type { E2eCoverage, E2eRunSummary } from '../../src/e2e/types'
import { formatDuration } from '../../utils/format'
import { formatRelative } from '../../utils/time'

const NEUTRAL = 'text-charcoal-400 dark:text-smoke-500'
const ACCENT = 'text-sapphire-700 dark:text-electric'

const STATUS_DOT = {
    passed: 'bg-emerald-500',
    failed: 'bg-red-500',
    blocked: 'bg-amber-400',
}

/** The four headline numbers: coverage, the latest run's verdict and tests, and when it ran. */
function Kpis({ coverage, latest }: { coverage: E2eCoverage | null | undefined; latest: E2eRunSummary | undefined }) {
    const totals = coverage?.totals
    const started = latest ? isoSeconds(latest.started_at) : null
    const secs = latest ? runSeconds(latest) : null
    const meta = latest ? STATUS_META[latest.status] : undefined
    return (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
                label="Coverage"
                value={totals ? formatPct(totals.coverage_pct) : '—'}
                valueClass={totals?.coverage_pct != null ? ACCENT : NEUTRAL}
                dotClass="bg-sapphire-700 dark:bg-electric"
                sub={
                    totals ? (
                        <>
                            <CoverageBar
                                className="mb-1.5 mt-1"
                                automated={totals.automated}
                                required={totals.required}
                            />
                            {totals.automated} of {totals.required} required cases automated
                            {totals.pending_ship > 0 && ` · ${totals.pending_ship} pending ship`}
                        </>
                    ) : (
                        'coverage.json is not published yet'
                    )
                }
            />
            <StatCard
                label="Latest run"
                value={meta?.text ?? '—'}
                valueClass={meta?.tone ?? NEUTRAL}
                dotClass={latest ? STATUS_DOT[latest.status] ?? 'bg-smoke-700' : 'bg-smoke-700'}
                sub={
                    latest ? (
                        <span className="block truncate">
                            {isE2eRunId(latest.run_id) ? (
                                <Link href={runHref(latest.run_id)} className="font-mono hover:underline">
                                    {latest.run_id}
                                </Link>
                            ) : (
                                <span className="font-mono">{latest.run_id}</span>
                            )}
                            {' · '}
                            {latest.status === 'failed'
                                ? `${plural(latest.totals.failed, 'test')} failed`
                                : latest.status === 'blocked'
                                  ? `${plural(latest.totals.blocked, 'test')} blocked`
                                  : 'nothing failed'}
                        </span>
                    ) : (
                        'no runs published yet'
                    )
                }
            />
            <StatCard
                label="Tests passed"
                value={latest ? `${latest.totals.passed}/${latest.totals.total}` : '—'}
                valueClass={latest ? 'text-emerald-600 dark:text-emerald-400' : NEUTRAL}
                dotClass="bg-emerald-600 dark:bg-emerald-400"
                sub={
                    latest ? (
                        <>
                            <CountsBar className="mb-1.5 mt-1" counts={latest.totals} />
                            <CountsText
                                counts={latest.totals}
                                always={['passed', 'failed', 'flaky', 'blocked', 'skipped']}
                            />
                        </>
                    ) : (
                        'in the latest run'
                    )
                }
            />
            <StatCard
                label="Last run"
                value={started != null ? formatRelative(started) : '—'}
                valueClass={started != null ? 'text-plum-600 dark:text-plum-300' : NEUTRAL}
                dotClass="bg-plum-600 dark:bg-plum-300"
                sub={
                    latest ? (
                        <span className="block truncate">
                            {triggerLabel(latest.trigger)} · {selectionLabel(latest.selection)} · {latest.target_env}
                            {secs != null && ` · took ${formatDuration(secs)}`}
                        </span>
                    ) : undefined
                }
            />
        </div>
    )
}

const HEALTH_RUNS = 40
const WEEK_S = 7 * 24 * 3600

/** Green from 95 %, amber from 80 %, red below; grey without a rate. */
const rateTone = (rate: number | null) =>
    rate == null
        ? NEUTRAL
        : rate >= 95
          ? 'text-emerald-600 dark:text-emerald-400'
          : rate >= 80
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-red-600 dark:text-red-400'

/** The suite's health: its last runs as a chart, and the pass rate of the last 7 days. */
function Health({ runs }: { runs: E2eRunSummary[] }) {
    const now = Date.now() / 1000
    const week = runs.filter((r) => {
        const t = isoSeconds(r.started_at)
        return t != null && now - t <= WEEK_S
    })
    const weekRate = passRate(sumCounts(week))
    const failedRuns = week.filter((r) => r.status === 'failed').length
    const shown = Math.min(runs.length, HEALTH_RUNS)
    return (
        <Surface className="mb-6 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                    <SectionHead
                        title="Suite health"
                        caption={`last ${plural(shown, 'run')} · oldest to newest · a bar opens its run`}
                    />
                </div>
                <div className="shrink-0 text-right">
                    <div className={`text-[11px] font-semibold uppercase tracking-wider ${dim}`}>
                        Pass rate · last 7 days
                    </div>
                    <div className={`text-2xl font-extrabold leading-tight tabular-nums ${rateTone(weekRate)}`}>
                        {formatPct(weekRate)}
                    </div>
                    <div className={`text-[11px] ${dim}`}>
                        {plural(week.length, 'run')}
                        {week.length > 0 && ` · ${failedRuns} failed`}
                    </div>
                </div>
            </div>
            <div className="mt-3">
                <RunHistoryChart runs={runs.slice(0, HEALTH_RUNS)} height={240} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                <StatusLegend kinds={['passed', 'failed', 'flaky', 'blocked']} />
                <PassRateKey />
            </div>
            <p className={`mt-2 text-[11px] ${dim}`}>
                Pass rate: the tests that passed (flaky ones included) out of those that passed or failed. Blocked tests
                (a missing account, a redeploy mid-run, staging down) don’t count either way.
            </p>
        </Surface>
    )
}

function Loading() {
    return (
        <>
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {['Coverage', 'Latest run', 'Tests passed', 'Last run'].map((label) => (
                    <StatCard key={label} label={label} value="…" valueClass={NEUTRAL} dotClass="bg-smoke-700" />
                ))}
            </div>
            <div
                role="status"
                aria-label="Loading areas"
                className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
            >
                {Array.from({ length: 4 }, (_, i) => (
                    <Surface key={i} className="animate-pulse p-5">
                        <div className="h-4 w-1/3 rounded bg-smoke-200 dark:bg-charcoal-400/40" />
                        <div className="mt-4 h-2 rounded-full bg-smoke-200 dark:bg-charcoal-400/40" />
                        <div className="mt-6 h-2 rounded-full bg-smoke-200 dark:bg-charcoal-400/40" />
                        <div className="mt-6 h-6 rounded bg-smoke-200 dark:bg-charcoal-400/40" />
                    </Surface>
                ))}
            </div>
            <SectionSkeleton title="Recent runs" rows={5} />
        </>
    )
}

export default function E2ePage() {
    const indexQuery = useE2eIndex()
    const coverageQuery = useE2eCoverage()
    const indexProblem = schemaProblem('index.json', indexQuery.data)
    const coverageProblem = schemaProblem('coverage.json', coverageQuery.data)
    const index = indexProblem ? null : indexQuery.data
    const coverage = coverageProblem ? null : coverageQuery.data
    const runs = React.useMemo(() => indexRuns(index), [index])
    const latest = runs[0]
    const areas = areaIds(coverage, runs)

    const router = useRouter()
    const runsArea = typeof router.query.area === 'string' && isAreaId(router.query.area) ? router.query.area : 'all'
    const setRunsArea = (area: string) => {
        const query = { ...router.query }
        delete query.area
        if (area !== 'all') query.area = area
        router.replace({ pathname: router.pathname, query }, undefined, {
            shallow: true,
            scroll: false,
        })
    }
    const areasRun = areas.filter((a) => runs.some((r) => ranArea(r, a)))
    const shownRuns = runsArea === 'all' ? runs : runs.filter((r) => ranArea(r, runsArea))

    const pending = indexQuery.isPending || coverageQuery.isPending
    // Both files answered "not published": the suite has not published a run yet.
    const nothing =
        indexQuery.isSuccess && coverageQuery.isSuccess && indexQuery.data == null && coverageQuery.data == null

    const errors = (
        <>
            {indexQuery.isError && (
                <FetchError
                    what="the run index"
                    error={indexQuery.error}
                    busy={indexQuery.isFetching}
                    onRetry={() => indexQuery.refetch()}
                />
            )}
            {coverageQuery.isError && (
                <FetchError
                    what="the coverage"
                    error={coverageQuery.error}
                    busy={coverageQuery.isFetching}
                    onRetry={() => coverageQuery.refetch()}
                />
            )}
            {indexProblem && (
                <FetchError what="the run index" error={indexProblem} onRetry={() => indexQuery.refetch()} />
            )}
            {coverageProblem && (
                <FetchError what="the coverage" error={coverageProblem} onRetry={() => coverageQuery.refetch()} />
            )}
        </>
    )

    let body: React.ReactNode
    if (pending) {
        body = <Loading />
    } else if (nothing) {
        body = <E2eEmpty />
    } else if (!index && !coverage) {
        // Every file failed (or has a schema this page cannot read): the errors are all there is.
        body = errors
    } else {
        const releases = runs.filter((r) => r.trigger === 'release').length
        const withCases = areas.filter((a) => (coverageArea(coverage, a)?.cases?.length ?? 0) > 0).length
        const notStarted = areas.filter((a) => isEmptyArea(coverageArea(coverage, a), runs, a))
        const activeAreas = areas.filter((a) => !notStarted.includes(a))
        body = (
            <>
                {errors}
                {index ? (
                    <E2eFreshness
                        latestTs={latest ? isoSeconds(latest.started_at) : null}
                        updatedTs={isoSeconds(index.updated_at)}
                    />
                ) : (
                    indexQuery.isSuccess && (
                        <E2eFreshness latestTs={null} updatedTs={null} note="— index.json is not published yet" />
                    )
                )}
                <Kpis coverage={coverage} latest={latest} />
                {runs.length > 0 && <Health runs={runs} />}

                <section className="mb-6">
                    <div className="mb-3">
                        <SectionHead
                            title="Areas"
                            caption={`${plural(areas.length, 'area')} · ${withCases} with cases · strips show each area’s last ${STRIP_RUNS} runs`}
                        />
                    </div>
                    {areas.length === 0 ? (
                        <Surface className={`py-16 text-center text-sm ${dim}`}>No areas are cataloged yet.</Surface>
                    ) : (
                        <>
                            {activeAreas.length > 0 && (
                                <div
                                    className={`grid grid-cols-1 gap-4 ${
                                        activeAreas.length <= 2
                                            ? 'md:grid-cols-2'
                                            : 'sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'
                                    }`}
                                >
                                    {activeAreas.map((area) => (
                                        <AreaCard
                                            key={area}
                                            area={area}
                                            coverage={coverageArea(coverage, area)}
                                            runs={runs}
                                        />
                                    ))}
                                </div>
                            )}
                            {activeAreas.length > 0 && <StatusLegend className="mt-3" none="no run" />}
                            {notStarted.length > 0 && (
                                <>
                                    <div
                                        className={`mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider ${dim}`}
                                    >
                                        Not started · no cases in the catalog yet
                                    </div>
                                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
                                        {notStarted.map((area) => (
                                            <AreaStub key={area} area={area} coverage={coverageArea(coverage, area)} />
                                        ))}
                                    </div>
                                </>
                            )}
                        </>
                    )}
                </section>

                <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <Surface className="p-5">
                        <SectionHead
                            title="Release sign-offs"
                            caption={
                                releases
                                    ? `${plural(releases, 'release run')} · newest first`
                                    : 'runs with trigger=release'
                            }
                        />
                        <ReleaseSignoffs runs={runs} />
                    </Surface>
                    <RunLauncher areas={activeAreas} coverage={coverage} runs={runs} />
                </div>

                <section className="mb-6">
                    <div className="mb-3">
                        <SectionHead
                            title="Recent runs"
                            caption={
                                index
                                    ? `${plural(shownRuns.length, 'run')}${
                                          runsArea === 'all'
                                              ? ''
                                              : ` that tested ${coverageArea(coverage, runsArea)?.title || runsArea}`
                                      } · newest first${
                                          coverage?.suite_sha ? ` · coverage at ${coverage.suite_sha.slice(0, 7)}` : ''
                                      }`
                                    : undefined
                            }
                        />
                    </div>
                    {areasRun.length > 1 && (
                        <div className="mb-3">
                            <FilterPills
                                label="Show runs"
                                options={[
                                    {
                                        id: 'all',
                                        label: 'All',
                                        title: 'Every run',
                                        count: runs.length,
                                    },
                                    ...areasRun.map((a) => {
                                        const title = coverageArea(coverage, a)?.title || a
                                        return {
                                            id: a,
                                            label: title,
                                            title: `Runs that tested ${title}, with that area's own result`,
                                            count: runs.filter((r) => ranArea(r, a)).length,
                                        }
                                    }),
                                ]}
                                value={runsArea}
                                onChange={setRunsArea}
                            />
                        </div>
                    )}
                    <RunsTable key={runsArea} runs={shownRuns} area={runsArea === 'all' ? undefined : runsArea} />
                </section>
            </>
        )
    }

    return (
        <div className="pt-8">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-3xl">
                    <h1 className="text-2xl font-extrabold tracking-tight text-charcoal-800 dark:text-white">E2E</h1>
                    <p className={`mt-1 text-sm ${dim}`}>
                        The end-to-end regression suite: real Playwright tests of shipped features against staging, with
                        real services and real data, organized by product area, user type and use case. Coverage is the
                        share of each area’s required cases that a test is tagged with. Read-only, from static files the
                        worker repo publishes.
                    </p>
                </div>
                {!nothing && <RunNowButton className="shrink-0" />}
            </div>
            {body}
        </div>
    )
}
