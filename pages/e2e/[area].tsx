import { Spinner } from 'flowbite-react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import React from 'react'
import { FetchError } from '../../components/FetchError'
import { StatCard } from '../../components/StatsDashboard'
import { Surface } from '../../components/Surface'
import { PassRateKey, RunHistoryChart } from '../../components/e2e/RunHistoryChart'
import { RunsTable } from '../../components/e2e/RunsTable'
import { CasesSection, caseFilterOf } from '../../components/e2e/CasesSection'
import type { CaseFilter } from '../../components/e2e/CasesSection'
import { E2eEmpty } from '../../components/e2e/E2eEmpty'
import { Breadcrumb, CoverageBar, STATUS_META, StatusLegend, dim } from '../../components/e2e/E2eStatus'
import { RunNowButton, RunNowPanel } from '../../components/e2e/RunNow'
import { SectionHead } from '../../components/frontend/SectionState'
import {
    isAreaId,
    isE2eRunId,
    runHref,
    schemaProblem,
    useE2eCoverage,
    useE2eIndex,
    useE2eRuns,
} from '../../src/e2e/client'
import {
    caseHistories,
    countsStatus,
    coverageArea,
    formatPct,
    indexRuns,
    isRequiredActive,
    isoSeconds,
    plural,
    ranArea,
    runArea,
    selectionLabel,
    triggerLabel,
} from '../../src/e2e/results'
import type { CaseHistory } from '../../src/e2e/results'
import type { E2eRun } from '../../src/e2e/types'
import { formatRelative } from '../../utils/time'

/** Runs whose tests are read for each case's latest result and last pass. */
const RESULT_RUNS = 10
/** Runs in the history chart. */
const CHART_RUNS = 40

const NEUTRAL = 'text-charcoal-400 dark:text-smoke-500'
const RED = 'text-red-600 dark:text-red-400'

function NotFound({ title, text }: { title: string; text: React.ReactNode }) {
    return (
        <Surface className="flex flex-col items-center justify-center gap-2 py-24 text-center">
            <span className="text-lg font-semibold">{title}</span>
            <span className={`text-sm ${dim}`}>{text}</span>
            <Link href="/e2e" className="mt-2 text-sm text-sapphire-700 dark:text-electric hover:underline">
                Back to E2E
            </Link>
        </Surface>
    )
}

export default function E2eAreaPage() {
    const router = useRouter()
    const area = typeof router.query.area === 'string' ? router.query.area : undefined
    const valid = isAreaId(area)
    const filter = caseFilterOf(router.query.show)
    const setFilter = (show: CaseFilter) => {
        const query = { ...router.query }
        delete query.show
        if (show !== 'all') query.show = show
        router.replace({ pathname: router.pathname, query }, undefined, {
            shallow: true,
            scroll: false,
        })
    }

    const indexQuery = useE2eIndex()
    const coverageQuery = useE2eCoverage()
    const indexProblem = schemaProblem('index.json', indexQuery.data)
    const coverageProblem = schemaProblem('coverage.json', coverageQuery.data)
    const index = indexProblem ? null : indexQuery.data
    const coverage = coverageProblem ? null : coverageQuery.data
    const runs = React.useMemo(() => indexRuns(index), [index])
    const areaRuns = valid ? runs.filter((r) => ranArea(r, area)) : []
    const cov = valid ? coverageArea(coverage, area) : undefined

    // Each case's latest result comes from the newest runs that tested the area. Only the
    // unbroken run of loaded files from the newest is read, so a case never shows an older
    // result while a newer file is still on its way or failed to load. A file that is not
    // published (null) has nothing to say and is read past.
    const resultIds = areaRuns
        .slice(0, RESULT_RUNS)
        .map((r) => r.run_id)
        .filter(isE2eRunId)
    const runQueries = useE2eRuns(resultIds)
    const loadedRuns: E2eRun[] = []
    for (const q of runQueries) {
        if (q.isPending || q.isError) break
        if (q.data && schemaProblem('run', q.data) == null) loadedRuns.push(q.data)
    }
    const resultsLoading = runQueries.some((q) => q.isPending)
    const failedRun = runQueries.find((q) => q.isError)
    // At most RESULT_RUNS files of one area's tests: cheap enough to read on every render.
    const histories = valid ? caseHistories(loadedRuns, area) : new Map<string, CaseHistory>()

    // A #case-<id> link (from a run page) lands before the rows exist: scroll once they do.
    const hasCases = (cov?.cases?.length ?? 0) > 0
    React.useEffect(() => {
        const id = hasCases ? window.location.hash.slice(1) : ''
        const row = id ? document.getElementById(id) : null
        row?.scrollIntoView({ block: 'center' })
    }, [hasCases])

    const pending = !router.isReady || indexQuery.isPending || coverageQuery.isPending
    const nothing =
        indexQuery.isSuccess && coverageQuery.isSuccess && indexQuery.data == null && coverageQuery.data == null
    const title = cov?.title || area || 'Area'

    const header = (
        <>
            <Breadcrumb
                items={[
                    { label: 'E2E', href: '/e2e' },
                    {
                        label: cov?.title || (valid ? area : 'area'),
                        mono: !cov?.title,
                    },
                ]}
            />
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h1 className="flex flex-wrap items-center gap-3 text-2xl font-extrabold tracking-tight text-charcoal-800 dark:text-white">
                        {title}
                        {cov?.prefix && (
                            <span className="rounded-md border border-smoke-300 dark:border-charcoal-400/60 px-1.5 py-0.5 font-mono text-xs font-semibold text-ash-500 dark:text-smoke-700">
                                {cov.prefix}
                            </span>
                        )}
                    </h1>
                    <p className={`mt-1 text-sm ${dim}`}>
                        End-to-end cases of the {title} area, grouped by user type, with each case’s latest result from
                        the area’s recent runs.
                        {cov?.owners?.length ? <> Owners: {cov.owners.join(', ')}.</> : null}
                    </p>
                </div>
                {!nothing && valid && <RunNowButton className="shrink-0" />}
            </div>
        </>
    )

    if (router.isReady && !valid) {
        return (
            <div className="pt-8">
                <NotFound
                    title="Not a valid area"
                    text="Area ids are lowercase letters, digits and dashes, as the folders under areas/ are named."
                />
            </div>
        )
    }
    if (pending) {
        return (
            <div className="pt-8">
                {header}
                <div className="flex items-center justify-center py-24">
                    <Spinner size="xl" />
                </div>
            </div>
        )
    }
    if (nothing) {
        return (
            <div className="pt-8">
                {header}
                <E2eEmpty area={area} />
            </div>
        )
    }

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

    // Neither file lists the area: say so, unless a failed fetch is why.
    if (!cov && !runs.some((r) => runArea(r, area as string))) {
        return (
            <div className="pt-8">
                {header}
                {errors}
                {!indexQuery.isError && !coverageQuery.isError && !indexProblem && !coverageProblem && (
                    <NotFound
                        title="Unknown area"
                        text={
                            <>
                                Neither the catalog nor any run lists <span className="font-mono">{area}</span>.
                            </>
                        }
                    />
                )}
            </div>
        )
    }

    const latest = areaRuns[0]
    const latestCounts = latest ? runArea(latest, area as string) : undefined
    const latestStatus = countsStatus(latestCounts)
    const latestAt = latest ? isoSeconds(latest.started_at) : null
    const cases = cov?.cases ?? []
    const required = cases.filter(isRequiredActive)
    const notAutomated = required.filter((c) => !c.automated)
    const failing = cases.filter((c) => histories.get(c.id)?.last?.status === 'failed')
    const readRuns = Math.min(areaRuns.length, RESULT_RUNS)

    return (
        <div className="pt-8">
            {header}
            {errors}

            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                    label="Coverage"
                    value={cov ? formatPct(cov.coverage_pct) : '—'}
                    valueClass={cov?.coverage_pct != null ? 'text-sapphire-700 dark:text-electric' : NEUTRAL}
                    dotClass="bg-sapphire-700 dark:bg-electric"
                    sub={
                        cov ? (
                            <>
                                <CoverageBar
                                    className="mb-1.5 mt-1"
                                    automated={cov.automated}
                                    required={cov.required}
                                />
                                {cov.automated} of {cov.required} required cases automated
                                {cov.optional > 0 && ` · optional ${cov.optional_automated}/${cov.optional}`}
                            </>
                        ) : (
                            'not in coverage.json'
                        )
                    }
                />
                <StatCard
                    label="Latest run"
                    value={latestStatus ? STATUS_META[latestStatus].text : '—'}
                    valueClass={latestStatus ? STATUS_META[latestStatus].tone : NEUTRAL}
                    dotClass={latestStatus ? STATUS_META[latestStatus].bar : 'bg-smoke-700'}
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
                                {latestAt != null && ` · ${formatRelative(latestAt)}`} · {triggerLabel(latest.trigger)}{' '}
                                · {selectionLabel(latest.selection)}
                            </span>
                        ) : (
                            'no run has tested this area yet'
                        )
                    }
                />
                <StatCard
                    label="Failing cases"
                    value={resultsLoading && failing.length === 0 ? '…' : readRuns ? failing.length : '—'}
                    valueClass={failing.length ? RED : NEUTRAL}
                    dotClass="bg-red-600 dark:bg-red-400"
                    sub={
                        <span className="block truncate" title={failing.map((c) => c.id).join(', ')}>
                            {failing.length
                                ? failing.map((c) => c.id).join(', ')
                                : readRuns
                                  ? 'none in the latest results'
                                  : 'no results yet'}
                        </span>
                    }
                />
                <StatCard
                    label="Not automated"
                    value={cov ? notAutomated.length : '—'}
                    valueClass={notAutomated.length ? 'text-amber-600 dark:text-amber-400' : NEUTRAL}
                    dotClass="bg-amber-500 dark:bg-amber-400"
                    sub={
                        cov
                            ? [
                                  notAutomated.length
                                      ? `required cases without a test`
                                      : required.length
                                        ? 'every required case has a test'
                                        : 'no required active cases',
                                  cov.pending_ship ? `${cov.pending_ship} pending ship` : null,
                              ]
                                  .filter(Boolean)
                                  .join(' · ')
                            : undefined
                    }
                />
            </div>

            <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
                <Surface className="flex flex-col p-5 lg:col-span-2">
                    <SectionHead
                        title="Run history"
                        caption={
                            areaRuns.length
                                ? `last ${plural(Math.min(areaRuns.length, CHART_RUNS), 'run')} that tested this area · oldest to newest · a bar opens its run`
                                : undefined
                        }
                    />
                    {areaRuns.length ? (
                        <>
                            <div className="mt-3">
                                <RunHistoryChart runs={areaRuns.slice(0, CHART_RUNS)} area={area as string} />
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                                <StatusLegend kinds={['passed', 'failed', 'flaky', 'blocked']} />
                                <PassRateKey />
                            </div>
                        </>
                    ) : (
                        <div
                            className={`mt-3 flex min-h-[8rem] flex-1 items-center justify-center rounded-xl border border-dashed border-smoke-300 dark:border-charcoal-400/60 text-sm ${dim}`}
                        >
                            No run has tested this area yet: its history starts with the first run that does.
                        </div>
                    )}
                </Surface>
                <RunNowPanel area={area} />
            </div>

            <section className="mb-6">
                <div className="mb-3">
                    <SectionHead
                        title="Cases"
                        caption={
                            cases.length
                                ? `${plural(cases.length, 'case')} · results from the last ${plural(readRuns, 'run')} that tested this area`
                                : undefined
                        }
                    />
                </div>
                {failedRun && (
                    <FetchError
                        what="a recent run's results"
                        error={failedRun.error}
                        busy={failedRun.isFetching}
                        onRetry={() => failedRun.refetch()}
                    />
                )}
                {cov ? (
                    <CasesSection
                        area={area as string}
                        cases={cases}
                        histories={histories}
                        loading={resultsLoading}
                        runsRead={readRuns}
                        filter={filter}
                        onFilter={setFilter}
                    />
                ) : (
                    <Surface className={`py-14 text-center text-sm ${dim}`}>
                        coverage.json is not published or does not list this area, so its cases are not known.
                    </Surface>
                )}
            </section>

            <section className="mb-6">
                <div className="mb-3">
                    <SectionHead
                        title="Runs"
                        caption={
                            areaRuns.length
                                ? `${plural(areaRuns.length, 'run')} that tested this area · newest first · this area’s result in each`
                                : undefined
                        }
                    />
                </div>
                <RunsTable runs={areaRuns} area={area as string} />
            </section>
        </div>
    )
}
