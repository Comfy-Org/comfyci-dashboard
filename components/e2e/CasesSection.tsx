import Link from 'next/link'
import React from 'react'
import { FiCheck, FiMinus } from 'react-icons/fi'
import { StatusPill } from '../StatusButton'
import { Surface } from '../Surface'
import { CopyButton } from './CopyButton'
import { CoverageBar, E2eStatusPill, FilterPills, dim } from './E2eStatus'
import { idChip } from './RunsTable'
import { SUITE_REPO, caseAnchor, casesGrep, dispatchCommand, isAreaId, isE2eRunId, runHref } from '../../src/e2e/client'
import { categoryLabel, isRequiredActive, plural } from '../../src/e2e/results'
import type { CaseHistory, CaseResult } from '../../src/e2e/results'
import type { E2eCoverageCase } from '../../src/e2e/types'
import { formatDuration } from '../../utils/format'
import { formatRelative } from '../../utils/time'

export type CaseFilter = 'all' | 'failing' | 'not-automated' | 'pending-ship'

/** ?show= of the area page; anything else is "all". */
export const caseFilterOf = (show: unknown): CaseFilter =>
    show === 'failing' || show === 'not-automated' || show === 'pending-ship' ? show : 'all'

const FILTERS: { id: CaseFilter; label: string; title: string }[] = [
    { id: 'all', label: 'All', title: 'Every case in the catalog' },
    {
        id: 'failing',
        label: 'Failing',
        title: 'Failed in the latest loaded run that tested it',
    },
    {
        id: 'not-automated',
        label: 'Not automated',
        title: 'No test carries its tag yet (retired cases left out)',
    },
    {
        id: 'pending-ship',
        label: 'Pending ship',
        title: 'Not shipped yet, so not counted in coverage',
    },
]

const matches = (filter: CaseFilter, c: E2eCoverageCase, h: CaseHistory | undefined) => {
    switch (filter) {
        case 'failing':
            return h?.last?.status === 'failed'
        case 'not-automated':
            return !c.automated && c.status !== 'retired'
        case 'pending-ship':
            return c.status === 'pending-ship'
        default:
            return true
    }
}

const th = 'whitespace-nowrap px-4 py-2.5 font-semibold'
const td = 'px-4 py-3 align-top'

const Pulse = () => (
    <span className="inline-block h-3 w-14 animate-pulse rounded bg-smoke-200 dark:bg-charcoal-400/40" />
)

/** "3h ago" linking to the run it was read from. */
const RunAge: React.FC<{ result: CaseResult }> = ({ result }) => {
    const text = result.at != null ? formatRelative(result.at) : `run ${result.runId}`
    const title = result.at != null ? new Date(result.at * 1000).toLocaleString() : undefined
    return isE2eRunId(result.runId) ? (
        <Link
            href={runHref(result.runId)}
            title={title}
            className="hover:text-sapphire-700 dark:hover:text-electric hover:underline"
        >
            {text}
        </Link>
    ) : (
        <span title={title}>{text}</span>
    )
}

function CaseRow({
    area,
    c,
    h,
    loading,
    runsRead,
}: {
    area: string
    c: E2eCoverageCase
    h: CaseHistory | undefined
    loading: boolean
    /** Runs read for results, for the "not in the last n runs" wording. */
    runsRead: number
}) {
    const last = h?.last ?? null
    const retired = c.status === 'retired'
    const category = last && last.status !== 'passed' ? categoryLabel(last.category) : null
    // Only a case with a test can run on its own.
    const grep = c.automated ? casesGrep([c.id]) : null
    return (
        <tr
            id={caseAnchor(c.id)}
            className={`scroll-mt-24 transition-colors hover:bg-smoke-200/60 dark:hover:bg-charcoal-700/40 target:bg-electric/10 ${
                last?.status === 'failed' ? 'bg-red-500/[0.06] dark:bg-red-500/[0.08]' : ''
            } ${retired ? 'opacity-60' : ''}`}
        >
            <td className={`${td} whitespace-nowrap`}>
                <div className="flex items-center gap-1.5">
                    <span className={idChip}>{c.id}</span>
                    {grep && (
                        <CopyButton
                            text={dispatchCommand({ area, grep })}
                            label={`Copy the command that runs ${c.id} alone`}
                            showText={false}
                            className="px-1.5 py-0.5"
                        />
                    )}
                </div>
            </td>
            <td className={td}>
                <div className="text-sm text-charcoal-800 dark:text-smoke-100">{c.title}</div>
                <div className={`mt-0.5 font-mono text-[11px] ${dim}`}>{c.use_case}</div>
            </td>
            <td className={`${td} whitespace-nowrap text-xs`}>
                {c.priority === 'required' ? 'Required' : <span className={dim}>Optional</span>}
            </td>
            <td className={`${td} whitespace-nowrap`}>
                {c.status === 'pending-ship' ? (
                    <StatusPill text="Pending ship" status="amber" title="Not shipped yet: not counted in coverage" />
                ) : retired ? (
                    <StatusPill text="Retired" status="neutral" title="Kept for history: not counted in coverage" />
                ) : (
                    <span className="text-xs">Active</span>
                )}
            </td>
            <td className={`${td} whitespace-nowrap text-xs`}>
                {c.automated ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        <FiCheck className="h-3.5 w-3.5" aria-hidden />
                        Yes
                        <span className={`font-normal ${dim}`}>· {plural(c.test_count, 'test')}</span>
                    </span>
                ) : (
                    <span className={`inline-flex items-center gap-1 ${dim}`}>
                        <FiMinus className="h-3.5 w-3.5" aria-hidden />
                        No
                    </span>
                )}
            </td>
            <td className={`${td} whitespace-nowrap`}>
                {last ? (
                    <div className="flex flex-col items-start gap-1">
                        <E2eStatusPill status={last.status} />
                        <span className={`text-[11px] ${dim}`}>
                            <RunAge result={last} />
                            {category && ` · ${category}`}
                        </span>
                    </div>
                ) : loading ? (
                    <Pulse />
                ) : (
                    <span
                        className={`text-xs ${dim}`}
                        title={`No test of this case ran in the last ${plural(runsRead, 'run')} read`}
                    >
                        —
                    </span>
                )}
            </td>
            <td className={`${td} whitespace-nowrap tabular-nums text-xs`}>
                {last ? formatDuration(last.durationMs / 1000) : loading ? <Pulse /> : <span className={dim}>—</span>}
            </td>
            <td className={`${td} whitespace-nowrap text-xs`}>
                {h?.lastPassed ? (
                    <RunAge result={h.lastPassed} />
                ) : loading ? (
                    <Pulse />
                ) : last ? (
                    <span className="text-red-600 dark:text-red-400">not in the last {plural(runsRead, 'run')}</span>
                ) : (
                    <span className={dim}>—</span>
                )}
            </td>
        </tr>
    )
}

/** One user type's cases, in catalog order, with how many of its required cases are automated. */
function UserTypeGroup({
    area,
    userType,
    cases,
    all,
    histories,
    loading,
    runsRead,
}: {
    area: string
    userType: string
    /** The cases the filter shows. */
    cases: E2eCoverageCase[]
    /** Every case of the user type, which its coverage is counted over. */
    all: E2eCoverageCase[]
    histories: Map<string, CaseHistory>
    loading: boolean
    runsRead: number
}) {
    const required = all.filter(isRequiredActive)
    const automated = required.filter((c) => c.automated).length
    return (
        <Surface className="mb-4 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-smoke-300 dark:border-charcoal-400/60 px-4 py-3">
                <div className="flex min-w-0 items-baseline gap-2">
                    <h3 className="truncate font-mono text-sm font-semibold text-charcoal-800 dark:text-smoke-100">
                        {userType}
                    </h3>
                    <span className={`text-[11px] ${dim}`}>
                        {cases.length === all.length
                            ? plural(all.length, 'case')
                            : `${cases.length} of ${plural(all.length, 'case')}`}
                    </span>
                </div>
                <div className={`flex items-center gap-2 whitespace-nowrap text-[11px] ${dim}`}>
                    <span>
                        {required.length
                            ? `${automated} of ${required.length} required automated`
                            : 'no required active cases'}
                    </span>
                    <span className="w-24 shrink-0">
                        <CoverageBar automated={automated} required={required.length} />
                    </span>
                </div>
            </div>
            <div className="overflow-x-auto scrollbar-thin">
                {/* Fixed columns, so the tables of every user type line up. */}
                <table className="w-full min-w-[62rem] table-fixed text-left text-sm">
                    <colgroup>
                        <col className="w-40" />
                        <col />
                        <col className="w-24" />
                        <col className="w-36" />
                        <col className="w-32" />
                        <col className="w-32" />
                        <col className="w-24" />
                        <col className="w-28" />
                    </colgroup>
                    <thead>
                        <tr
                            className={`border-b border-smoke-200 dark:border-charcoal-400/40 text-[11px] uppercase tracking-wider ${dim}`}
                        >
                            <th className={th}>Case</th>
                            <th className={th}>Title · use case</th>
                            <th className={th}>Priority</th>
                            <th className={th}>Status</th>
                            <th className={th}>Automated</th>
                            <th className={th}>Last result</th>
                            <th className={th}>Duration</th>
                            <th className={th}>Last passed</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-smoke-200 dark:divide-charcoal-400/40">
                        {cases.map((c) => (
                            <CaseRow
                                key={c.id}
                                area={area}
                                c={c}
                                h={histories.get(c.id)}
                                loading={loading}
                                runsRead={runsRead}
                            />
                        ))}
                    </tbody>
                </table>
            </div>
        </Surface>
    )
}

/**
 * An area's catalog grouped by user type, each case with its latest result, duration and
 * last pass read from the area's recent runs, behind the filter bar.
 */
export const CasesSection: React.FC<{
    area: string
    cases: E2eCoverageCase[]
    histories: Map<string, CaseHistory>
    /** True while the recent runs' tests are loading. */
    loading: boolean
    /** Runs read for results. */
    runsRead: number
    filter: CaseFilter
    onFilter: (f: CaseFilter) => void
}> = ({ area, cases, histories, loading, runsRead, filter, onFilter }) => {
    if (cases.length === 0) {
        return (
            <Surface className={`py-14 text-center text-sm ${dim}`}>
                No cases in the catalog yet. They are added to{' '}
                {isAreaId(area) ? (
                    <a
                        href={`${SUITE_REPO}/blob/main/areas/${area}/cases.yaml`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-xs hover:underline"
                    >
                        areas/{area}/cases.yaml
                    </a>
                ) : (
                    <span className="font-mono text-xs">cases.yaml</span>
                )}{' '}
                in the suite repo.
            </Surface>
        )
    }

    const counts = Object.fromEntries(
        FILTERS.map((f) => [f.id, cases.filter((c) => matches(f.id, c, histories.get(c.id))).length])
    ) as Record<CaseFilter, number>
    const shown = cases.filter((c) => matches(filter, c, histories.get(c.id)))
    const groups: { userType: string; cases: E2eCoverageCase[] }[] = []
    for (const c of shown) {
        const g = groups.find((x) => x.userType === c.user_type)
        if (g) g.cases.push(c)
        else groups.push({ userType: c.user_type, cases: [c] })
    }
    const emptyText: Record<CaseFilter, string> = {
        all: 'No cases.',
        failing: loading ? 'Loading the latest results…' : 'No case failed in the latest run that tested it.',
        'not-automated': 'Every case that counts has a test.',
        'pending-ship': 'No case is waiting for its feature to ship.',
    }

    return (
        <>
            <div className="mb-4">
                <FilterPills
                    label="Show cases"
                    options={FILTERS.map((f) => ({
                        ...f,
                        count: counts[f.id],
                    }))}
                    value={filter}
                    onChange={onFilter}
                />
            </div>
            {groups.length === 0 ? (
                <Surface className={`py-14 text-center text-sm ${dim}`}>{emptyText[filter]}</Surface>
            ) : (
                groups.map((g) => (
                    <UserTypeGroup
                        key={g.userType}
                        area={area}
                        userType={g.userType}
                        cases={g.cases}
                        all={cases.filter((c) => c.user_type === g.userType)}
                        histories={histories}
                        loading={loading}
                        runsRead={runsRead}
                    />
                ))
            )}
        </>
    )
}
