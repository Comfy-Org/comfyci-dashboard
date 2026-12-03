import { Spinner } from 'flowbite-react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import React from 'react'
import { FiExternalLink } from 'react-icons/fi'
import { FetchError } from '../../../components/FetchError'
import { CopyableCommand } from '../../../components/ReblessCallout'
import { StatCard } from '../../../components/StatsDashboard'
import { Surface } from '../../../components/Surface'
import {
    Breadcrumb,
    CountsBar,
    CountsText,
    E2eStatusPill,
    FilterPills,
    RunStatusPill,
    STATUS_META,
    dim,
} from '../../../components/e2e/E2eStatus'
import { ReleaseChip, idChip } from '../../../components/e2e/RunsTable'
import { SectionHead } from '../../../components/frontend/SectionState'
import {
    areaHref,
    caseAnchor,
    casesGrep,
    dispatchCommand,
    githubRunId,
    githubRunUrl,
    rerunFailedCommand,
    runLogCommand,
    isAreaId,
    isCaseId,
    isE2eRunId,
    schemaProblem,
    suiteCommitUrl,
    useE2eCoverage,
    useE2eRun,
} from '../../../src/e2e/client'
import {
    STATUS_ORDER,
    areaIds,
    categoryLabel,
    countsStatus,
    coverageArea,
    formatPct,
    isoSeconds,
    plural,
    runSeconds,
    selectionLabel,
    triggerLabel,
    worstStatus,
} from '../../../src/e2e/results'
import type { E2eRun, E2eTest, E2eTestStatus } from '../../../src/e2e/types'
import { formatDuration } from '../../../utils/format'
import { formatRelative } from '../../../utils/time'

type TestFilter = 'all' | E2eTestStatus

const filterOf = (show: unknown): TestFilter =>
    typeof show === 'string' && (STATUS_ORDER as string[]).includes(show) ? (show as E2eTestStatus) : 'all'

const SEVERITY: E2eTestStatus[] = ['failed', 'blocked', 'flaky', 'passed', 'skipped']
const severity = (s: E2eTestStatus) => {
    const i = SEVERITY.indexOf(s)
    return i === -1 ? SEVERITY.length : i
}

const NEUTRAL = 'text-charcoal-400 dark:text-smoke-500'
const th = 'whitespace-nowrap px-4 py-2.5 font-semibold'
const td = 'px-4 py-3 align-top'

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

/** A fact of the run: a small label over its value. */
const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div className="min-w-0">
        <div className={`text-[10px] font-semibold uppercase tracking-wider ${dim}`}>{label}</div>
        <div className="mt-0.5 truncate text-sm text-charcoal-800 dark:text-smoke-100">{children}</div>
    </div>
)

const Sha: React.FC<{
    sha: string | null | undefined
    href?: string | null
}> = ({ sha, href }) => {
    if (!sha) return <span className={dim}>unknown</span>
    return href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="font-mono hover:underline" title={sha}>
            {sha.slice(0, 7)}
        </a>
    ) : (
        <span className="font-mono" title={sha}>
            {sha.slice(0, 7)}
        </span>
    )
}

/** A case id chip, linking to its row on the area page when both ids have the expected shape. */
const CaseChip: React.FC<{ area: string; id: string }> = ({ area, id }) =>
    isAreaId(area) && isCaseId(id) ? (
        <Link href={`${areaHref(area)}#${caseAnchor(id)}`} className={`${idChip} hover:underline`}>
            {id}
        </Link>
    ) : (
        <span className={idChip}>{String(id)}</span>
    )

function TestRow({ t }: { t: E2eTest }) {
    const category = t.status !== 'passed' ? categoryLabel(t.failure_category) : null
    return (
        <tr
            className={`transition-colors hover:bg-smoke-200/60 dark:hover:bg-charcoal-700/40 ${
                t.status === 'failed' ? 'bg-red-500/[0.06] dark:bg-red-500/[0.08]' : ''
            }`}
        >
            <td className={`${td} whitespace-nowrap`}>
                <E2eStatusPill status={t.status} />
                {category && <div className={`mt-1 text-[11px] ${STATUS_META[t.status]?.tone ?? dim}`}>{category}</div>}
            </td>
            <td className={td}>
                <div className="text-sm text-charcoal-800 dark:text-smoke-100">{t.title}</div>
                <div className={`mt-0.5 break-all font-mono text-[11px] ${dim}`}>{t.file}</div>
            </td>
            <td className={`${td} truncate`}>
                {t.use_case ? (
                    <span className="font-mono text-xs text-charcoal-800 dark:text-smoke-200" title={t.use_case}>
                        {t.use_case}
                    </span>
                ) : (
                    <span className={`text-xs ${dim}`} title="The spec is outside a user-type folder">
                        —
                    </span>
                )}
            </td>
            <td className={td}>
                <div className="flex flex-wrap gap-1">
                    {(t.case_ids ?? []).map((id) => (
                        <CaseChip key={id} area={t.area} id={id} />
                    ))}
                </div>
            </td>
            <td className={td}>
                <div className="flex flex-wrap gap-1">
                    {(t.tags ?? []).map((tag) => (
                        <span
                            key={tag}
                            className="rounded-md border border-smoke-300 dark:border-charcoal-400/60 px-1.5 py-0.5 font-mono text-[10px] text-ash-500 dark:text-smoke-700"
                        >
                            {tag}
                        </span>
                    ))}
                </div>
            </td>
            <td className={`${td} whitespace-nowrap text-right tabular-nums text-xs`}>
                {formatDuration((t.duration_ms ?? 0) / 1000)}
            </td>
            <td className={`${td} whitespace-nowrap text-right tabular-nums text-xs`}>
                {t.retries > 0 ? t.retries : <span className={dim}>0</span>}
            </td>
        </tr>
    )
}

/** Group name of the tests whose spec is outside a user-type folder (user_type null). */
const OTHER = 'Other'

const byWorst = (a: E2eTest, b: E2eTest) =>
    severity(a.status) - severity(b.status) || a.file.localeCompare(b.file) || a.title.localeCompare(b.title)

interface UserTypeTests {
    /** The user type, or null for the "Other" group. */
    userType: string | null
    tests: E2eTest[]
    worst: E2eTestStatus
}

/**
 * An area's tests by user type, the worst first in each. Groups with the worst result
 * come first; at the same result, named user types come before "Other", then by name.
 */
function userTypeGroups(tests: E2eTest[]): UserTypeTests[] {
    const groups = new Map<string | null, E2eTest[]>()
    for (const t of tests) {
        const key = t.user_type || null
        groups.set(key, [...(groups.get(key) ?? []), t])
    }
    return Array.from(groups, ([userType, list]) => {
        const sorted = [...list].sort(byWorst)
        return { userType, tests: sorted, worst: sorted[0].status }
    }).sort(
        (a, b) =>
            severity(a.worst) - severity(b.worst) ||
            Number(a.userType == null) - Number(b.userType == null) ||
            (a.userType ?? '').localeCompare(b.userType ?? '')
    )
}

/** One area's tests of the run, grouped by user type, the worst first. */
function AreaTests({ area, title, tests }: { area: string; title: string; tests: E2eTest[] }) {
    const groups = userTypeGroups(tests)
    const status = tests.reduce<E2eTestStatus | null>((s, t) => worstStatus(s, t.status), null)
    return (
        <Surface className="mb-4 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-smoke-300 dark:border-charcoal-400/60 px-4 py-3">
                <div className="flex min-w-0 items-baseline gap-2">
                    {isAreaId(area) ? (
                        <Link
                            href={areaHref(area)}
                            className="truncate text-sm font-semibold text-charcoal-800 dark:text-smoke-100 hover:text-sapphire-700 dark:hover:text-electric hover:underline"
                        >
                            {title}
                        </Link>
                    ) : (
                        <span className="truncate text-sm font-semibold">{title}</span>
                    )}
                    <span className={`text-[11px] ${dim}`}>{plural(tests.length, 'test')}</span>
                </div>
                {status && <E2eStatusPill status={status} />}
            </div>
            <div className="overflow-x-auto scrollbar-thin">
                {/* Fixed columns, so the tables of every area line up. */}
                <table className="w-full min-w-[64rem] table-fixed text-left text-sm">
                    <colgroup>
                        <col className="w-28" />
                        <col />
                        <col className="w-48" />
                        <col className="w-56" />
                        <col className="w-28" />
                        <col className="w-24" />
                        <col className="w-20" />
                    </colgroup>
                    <thead>
                        <tr
                            className={`border-b border-smoke-200 dark:border-charcoal-400/40 text-[11px] uppercase tracking-wider ${dim}`}
                        >
                            <th className={th}>Result</th>
                            <th className={th}>Test</th>
                            <th className={th}>Use case</th>
                            <th className={th}>Cases</th>
                            <th className={th}>Tags</th>
                            <th className={`${th} text-right`}>Duration</th>
                            <th className={`${th} text-right`}>Retries</th>
                        </tr>
                    </thead>
                    {groups.map((g) => (
                        <tbody
                            // A user-type folder is never named '', so it cannot clash with "Other".
                            key={g.userType ?? ''}
                            className="divide-y divide-smoke-200 dark:divide-charcoal-400/40 border-b border-smoke-200 dark:border-charcoal-400/40 last:border-b-0"
                        >
                            <tr className="bg-smoke-200/50 dark:bg-charcoal-700/40">
                                <th
                                    colSpan={7}
                                    scope="rowgroup"
                                    className="px-4 py-1.5 text-left text-[11px] font-semibold normal-case tracking-normal"
                                    title={g.userType == null ? 'Specs outside a user-type folder' : undefined}
                                >
                                    <span
                                        className={
                                            g.userType == null
                                                ? 'text-charcoal-800 dark:text-smoke-200'
                                                : 'font-mono text-charcoal-800 dark:text-smoke-200'
                                        }
                                    >
                                        {g.userType ?? OTHER}
                                    </span>
                                    <span className={`ml-2 font-normal ${dim}`}>
                                        {plural(g.tests.length, 'test')}
                                        {g.userType == null && ' · outside a user-type folder'}
                                    </span>
                                </th>
                            </tr>
                            {g.tests.map((t, i) => (
                                <TestRow key={`${t.file}-${t.title}-${i}`} t={t} />
                            ))}
                        </tbody>
                    ))}
                </table>
            </div>
        </Surface>
    )
}

function RunBody({ run, coverageTitle }: { run: E2eRun; coverageTitle: (area: string) => string }) {
    const router = useRouter()
    const filter = filterOf(router.query.show)
    const setFilter = (show: TestFilter) => {
        const query = { ...router.query }
        delete query.show
        if (show !== 'all') query.show = show
        router.replace({ pathname: router.pathname, query }, undefined, {
            shallow: true,
            scroll: false,
        })
    }

    const tests = run.tests ?? []
    const totals = run.totals
    const secs = runSeconds(run)
    const started = isoSeconds(run.started_at)
    const finished = isoSeconds(run.finished_at)
    const areas = areaIds(null, [run])

    // Commands for following up from a terminal. The log and the re-run need the run on
    // GitHub (a local run has none); re-running the failing cases needs only their ids.
    const ghId = githubRunId(run)
    const failing = tests.filter((t) => t.status === 'failed')
    const failingIds = Array.from(new Set(failing.flatMap((t) => t.case_ids)))
    const failingAreas = Array.from(new Set(failing.map((t) => t.area)))
    const retryGrep = casesGrep(failingIds)
    const commands: { label: string; command: string }[] = []
    if (ghId && run.status !== 'passed') {
        commands.push({
            label: 'Read the log of its failed steps',
            command: runLogCommand(ghId),
        })
        commands.push({
            label: 'Re-run its failed jobs',
            command: rerunFailedCommand(ghId),
        })
    }
    if (retryGrep) {
        commands.push({
            label: `Run the ${plural(failingIds.length, 'failing case')} again, alone`,
            command: dispatchCommand({
                area: failingAreas.length === 1 ? failingAreas[0] : undefined,
                grep: retryGrep,
            }),
        })
    }
    const shown = filter === 'all' ? tests : tests.filter((t) => t.status === filter)
    const byArea = areas
        .map((area) => ({ area, tests: shown.filter((t) => t.area === area) }))
        .filter((g) => g.tests.length > 0)
    // Tests of an area the summary does not list (or with an id of another shape) still show.
    const listed = new Set(areas)
    const stray = shown.filter((t) => !listed.has(t.area))
    const blockedWhy = Array.from(
        new Set(tests.filter((t) => t.status === 'blocked').map((t) => categoryLabel(t.failure_category) ?? 'unknown'))
    )

    return (
        <>
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                    label="Tests passed"
                    value={`${totals.passed}/${totals.total}`}
                    valueClass="text-emerald-600 dark:text-emerald-400"
                    dotClass="bg-emerald-600 dark:bg-emerald-400"
                    sub={
                        <>
                            <CountsBar className="mb-1.5 mt-1" counts={totals} />
                            <CountsText counts={totals} always={['passed', 'failed', 'flaky', 'blocked', 'skipped']} />
                        </>
                    }
                />
                <StatCard
                    label="Failed"
                    value={totals.failed}
                    valueClass={totals.failed ? STATUS_META.failed.tone : NEUTRAL}
                    dotClass="bg-red-600 dark:bg-red-400"
                    sub={totals.failed ? 'assertions and timeouts' : 'nothing failed'}
                />
                <StatCard
                    label="Flaky"
                    value={totals.flaky}
                    valueClass={totals.flaky ? STATUS_META.flaky.tone : NEUTRAL}
                    dotClass="bg-plum-600 dark:bg-plum-300"
                    sub={totals.flaky ? 'passed only on a retry' : 'every pass was first time'}
                />
                <StatCard
                    label="Blocked"
                    value={totals.blocked}
                    valueClass={totals.blocked ? STATUS_META.blocked.tone : NEUTRAL}
                    dotClass="bg-amber-500 dark:bg-amber-400"
                    sub={totals.blocked ? blockedWhy.join(', ') : 'every test could run'}
                />
            </div>

            <Surface className="mb-6 p-5">
                <SectionHead title="Run" />
                <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
                    <Fact label="Started">{started != null ? new Date(started * 1000).toLocaleString() : '—'}</Fact>
                    <Fact label="Finished">{finished != null ? new Date(finished * 1000).toLocaleString() : '—'}</Fact>
                    <Fact label="Duration">{secs != null ? formatDuration(secs) : '—'}</Fact>
                    <Fact label="Attempt">{run.run_attempt}</Fact>
                    <Fact label="Suite commit">
                        <Sha sha={run.suite_sha} href={suiteCommitUrl(run.suite_sha)} />
                    </Fact>
                    <Fact label="Deployed commit">
                        <Sha sha={run.deployed_sha} />
                    </Fact>
                </div>
                <div className="mt-5 border-t border-smoke-200 dark:border-charcoal-400/40 pt-4">
                    <div className={`mb-2 text-[11px] font-semibold uppercase tracking-wider ${dim}`}>Areas</div>
                    <ul className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
                        {areas.map((area) => {
                            const c = run.areas[area]
                            const st = countsStatus(c)
                            return (
                                <li key={area} className="min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <Link
                                            href={areaHref(area)}
                                            className="truncate text-sm font-semibold text-charcoal-800 dark:text-smoke-100 hover:text-sapphire-700 dark:hover:text-electric hover:underline"
                                        >
                                            {coverageTitle(area)}
                                        </Link>
                                        <span className={`shrink-0 text-[11px] tabular-nums ${dim}`}>
                                            {formatDuration((c.duration_ms ?? 0) / 1000)} · coverage{' '}
                                            {formatPct(c.coverage_pct)}
                                        </span>
                                    </div>
                                    <CountsBar className="mt-1.5" counts={c} />
                                    <div className="mt-1 flex items-center justify-between gap-2">
                                        <CountsText counts={c} />
                                        {st && (
                                            <span className={`text-[11px] font-semibold ${STATUS_META[st].tone}`}>
                                                {STATUS_META[st].text}
                                            </span>
                                        )}
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                </div>
                {commands.length > 0 && (
                    <div className="mt-5 border-t border-smoke-200 dark:border-charcoal-400/40 pt-4">
                        <div className={`mb-2 text-[11px] font-semibold uppercase tracking-wider ${dim}`}>
                            From a terminal · GitHub CLI
                        </div>
                        <div className="grid grid-cols-1 gap-x-6 gap-y-3 lg:grid-cols-2">
                            {commands.map((c) => (
                                <div key={c.label} className="min-w-0">
                                    <p className={`mb-1 text-[11px] ${dim}`}>{c.label}</p>
                                    <CopyableCommand command={c.command} wrap />
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </Surface>

            <section className="mb-6">
                <div className="mb-3">
                    <SectionHead
                        title="Tests"
                        caption={`${plural(tests.length, 'test')} · by area and user type, the worst first`}
                    />
                </div>
                <div className="mb-4">
                    <FilterPills
                        label="Show tests"
                        options={[
                            {
                                id: 'all' as TestFilter,
                                label: 'All',
                                title: 'Every test of the run',
                                count: tests.length,
                            },
                            ...SEVERITY.map((s) => ({
                                id: s as TestFilter,
                                label: STATUS_META[s].text,
                                title: STATUS_META[s].title,
                                count: tests.filter((t) => t.status === s).length,
                            })),
                        ]}
                        value={filter}
                        onChange={setFilter}
                    />
                </div>
                {byArea.length === 0 && stray.length === 0 ? (
                    <Surface className={`py-14 text-center text-sm ${dim}`}>
                        {tests.length ? 'No test of the run has this result.' : 'This run has no tests.'}
                    </Surface>
                ) : (
                    <>
                        {byArea.map((g) => (
                            <AreaTests key={g.area} area={g.area} title={coverageTitle(g.area)} tests={g.tests} />
                        ))}
                        {stray.length > 0 && <AreaTests area="" title="Other tests" tests={stray} />}
                    </>
                )}
            </section>
        </>
    )
}

export default function E2eRunPage() {
    const router = useRouter()
    const id = typeof router.query.id === 'string' ? router.query.id : undefined
    const valid = isE2eRunId(id)
    const runQuery = useE2eRun(router.isReady && valid ? id : undefined)
    // Only for the areas' titles: the run page does not wait for it.
    const coverageQuery = useE2eCoverage()
    const run = runQuery.data
    const problem = schemaProblem(`runs/${id}.json`, run)
    const coverageTitle = (area: string) => coverageArea(coverageQuery.data, area)?.title || area

    const crumbs = (
        <Breadcrumb
            items={[
                { label: 'E2E', href: '/e2e' },
                { label: `Run ${valid ? id : ''}`, mono: true },
            ]}
        />
    )

    if (router.isReady && !valid) {
        return (
            <div className="pt-8">
                <NotFound
                    title="Not a valid run id"
                    text="Run ids are GitHub Actions run ids, as the run's file under runs/ is named."
                />
            </div>
        )
    }
    if (!router.isReady || runQuery.isPending) {
        return (
            <div className="pt-8">
                {crumbs}
                <div className="flex items-center justify-center py-24">
                    <Spinner size="xl" />
                </div>
            </div>
        )
    }
    if (runQuery.isError || problem) {
        return (
            <div className="pt-8">
                {crumbs}
                <FetchError
                    what="the run"
                    error={problem ?? runQuery.error}
                    busy={runQuery.isFetching}
                    onRetry={() => runQuery.refetch()}
                />
            </div>
        )
    }
    if (!run) {
        return (
            <div className="pt-8">
                {crumbs}
                <NotFound
                    title="Run not published"
                    text={
                        <>
                            No file for run <span className="font-mono">{id}</span> is published yet. It appears once
                            the run has finished and the worker has mirrored its summary.
                        </>
                    }
                />
            </div>
        )
    }

    const gh = githubRunUrl(run)
    const started = isoSeconds(run.started_at)
    const secs = runSeconds(run)
    return (
        <div className="pt-8">
            {crumbs}
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h1 className="flex flex-wrap items-center gap-3 text-2xl font-extrabold tracking-tight text-charcoal-800 dark:text-white">
                        <span>
                            Run <span className="font-mono">{run.run_id}</span>
                        </span>
                        <RunStatusPill status={run.status} />
                        <ReleaseChip run={run} />
                    </h1>
                    <p className={`mt-1 text-sm ${dim}`}>
                        {triggerLabel(run.trigger)} · {selectionLabel(run.selection)} ·{' '}
                        <span className="font-mono">{run.target_env}</span>
                        {started != null && <> · {formatRelative(started)}</>}
                        {secs != null && <> · took {formatDuration(secs)}</>}
                    </p>
                </div>
                {gh && (
                    <a
                        href={gh}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-smoke-300 dark:border-charcoal-400/60 px-3 text-sm font-medium text-charcoal-800 dark:text-smoke-200 transition hover:border-electric/50 dark:hover:text-electric"
                    >
                        View on GitHub
                        <FiExternalLink className="h-3.5 w-3.5" aria-hidden />
                    </a>
                )}
            </div>
            <RunBody run={run} coverageTitle={coverageTitle} />
        </div>
    )
}
