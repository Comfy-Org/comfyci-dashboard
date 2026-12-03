import Link from 'next/link'
import React from 'react'
import { FiExternalLink } from 'react-icons/fi'
import { Pager } from '../Pager'
import { Surface } from '../Surface'
import { CountsBar, CountsText, E2eStatusPill, RunStatusPill, dim } from './E2eStatus'
import { githubRunUrl, isE2eRunId, runHref } from '../../src/e2e/client'
import { countsStatus, isoSeconds, runArea, runSeconds, selectionLabel, triggerLabel } from '../../src/e2e/results'
import type { E2eRunSummary } from '../../src/e2e/types'
import { formatDuration } from '../../utils/format'
import { dateUtc, formatRelative } from '../../utils/time'

const PAGE_SIZE = 20

export const idChip =
    'rounded bg-smoke-200 dark:bg-charcoal-700 px-1.5 py-0.5 font-mono text-xs text-sapphire-700 dark:text-plum-300'
const th = 'px-5 py-3 font-semibold'
const td = 'px-5 py-3 align-top'

/** A run's id as a chip linking to its page; plain text for an id of another shape. */
export const RunChip: React.FC<{ run: Pick<E2eRunSummary, 'run_id'> }> = ({ run }) =>
    isE2eRunId(run.run_id) ? (
        <Link href={runHref(run.run_id)} className={`${idChip} hover:underline`}>
            {run.run_id}
        </Link>
    ) : (
        <span className={idChip}>{String(run.run_id)}</span>
    )

/** Product and version of a release run, as a quiet chip. */
export const ReleaseChip: React.FC<{ run: Pick<E2eRunSummary, 'release'> }> = ({ run }) =>
    run.release ? (
        <span className="inline-flex items-center gap-1 rounded-md border border-smoke-300 dark:border-charcoal-400/60 px-1.5 py-0.5 text-[11px] font-semibold text-charcoal-800 dark:text-smoke-200">
            {run.release.product}
            <span className="font-mono font-normal">{run.release.version}</span>
        </span>
    ) : null

/** The run on GitHub, as a small external link; nothing when its URL is not the suite's run page. */
export const GithubRunLink: React.FC<{
    run: Pick<E2eRunSummary, 'run_url'>
    text?: string
}> = ({ run, text = 'GitHub' }) => {
    const href = githubRunUrl(run)
    if (!href) return null
    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 text-[11px] ${dim} hover:text-sapphire-700 dark:hover:text-electric hover:underline`}
        >
            {text}
            <FiExternalLink className="h-3 w-3" aria-hidden />
        </a>
    )
}

/** When a run started: relative, with the local date and time under it. */
export const StartedCell: React.FC<{ iso: string }> = ({ iso }) => {
    const t = isoSeconds(iso)
    if (t == null) return <span className={dim}>—</span>
    return (
        <>
            <div className="text-sm">{formatRelative(t)}</div>
            <div className={`text-[11px] ${dim}`}>{new Date(t * 1000).toLocaleString()}</div>
        </>
    )
}

/**
 * Runs, newest first, paged. With `area`, the Status and Tests columns are that area's
 * own result in each run rather than the whole run's.
 */
export const RunsTable: React.FC<{ runs: E2eRunSummary[]; area?: string }> = ({ runs, area }) => {
    const [page, setPage] = React.useState(1)
    const totalPages = Math.max(1, Math.ceil(runs.length / PAGE_SIZE))
    const pageRuns = runs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    if (runs.length === 0) {
        return <Surface className={`py-16 text-center text-sm ${dim}`}>No runs have been published yet.</Surface>
    }
    return (
        <>
            <Surface className="overflow-hidden">
                <div className="overflow-x-auto scrollbar-thin">
                    <table className="w-full text-left text-sm">
                        <thead>
                            <tr
                                className={`border-b border-smoke-300 dark:border-charcoal-400/60 text-[11px] uppercase tracking-wider ${dim}`}
                            >
                                <th className={th}>Run</th>
                                <th className={th}>Started</th>
                                <th className={th}>Trigger</th>
                                <th className={th}>Selection</th>
                                <th className={th}>Env</th>
                                <th className={th}>Status</th>
                                <th className={th}>Tests</th>
                                <th className={th}>Duration</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-smoke-200 dark:divide-charcoal-400/40">
                            {pageRuns.map((run, i) => {
                                const secs = runSeconds(run)
                                const counts = area ? runArea(run, area) : run.totals
                                const areaStatus = area ? countsStatus(counts) : null
                                const failed = area ? areaStatus === 'failed' : run.status === 'failed'
                                return (
                                    <tr
                                        key={`${run.run_id}-${run.run_attempt}-${i}`}
                                        className={`transition-colors hover:bg-smoke-200/60 dark:hover:bg-charcoal-700/40 ${
                                            failed ? 'bg-red-500/[0.06] dark:bg-red-500/[0.08]' : ''
                                        }`}
                                    >
                                        <td className={td}>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <RunChip run={run} />
                                                {run.run_attempt > 1 && (
                                                    <span className={`text-[11px] ${dim}`}>
                                                        attempt {run.run_attempt}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="mt-1">
                                                <GithubRunLink run={run} />
                                            </div>
                                        </td>
                                        <td className={`${td} whitespace-nowrap`}>
                                            <StartedCell iso={run.started_at} />
                                        </td>
                                        <td className={td}>
                                            <div className="flex flex-col items-start gap-1">
                                                <span>{triggerLabel(run.trigger)}</span>
                                                <ReleaseChip run={run} />
                                            </div>
                                        </td>
                                        <td className={`${td} whitespace-nowrap`}>{selectionLabel(run.selection)}</td>
                                        <td className={td}>
                                            <span className="font-mono text-xs">{run.target_env}</span>
                                        </td>
                                        <td className={td}>
                                            {area ? (
                                                areaStatus ? (
                                                    <E2eStatusPill status={areaStatus} />
                                                ) : (
                                                    <span className={dim}>—</span>
                                                )
                                            ) : (
                                                <RunStatusPill status={run.status} />
                                            )}
                                        </td>
                                        <td className={`${td} min-w-[12rem]`}>
                                            <CountsBar counts={counts} className="mt-1 max-w-[14rem]" />
                                            <CountsText counts={counts} className="mt-1.5" />
                                        </td>
                                        <td className={`${td} whitespace-nowrap tabular-nums`}>
                                            {secs != null ? formatDuration(secs) : '—'}
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </Surface>
            {totalPages > 1 && (
                <div className="mt-4 flex justify-center">
                    <Pager currentPage={page} totalPages={totalPages} onPageChange={setPage} />
                </div>
            )}
        </>
    )
}

/** Runs with trigger=release: what was signed off, its verdict and when. */
export const ReleaseSignoffs: React.FC<{
    runs: E2eRunSummary[]
    limit?: number
}> = ({ runs, limit = 6 }) => {
    const releases = runs.filter((r) => r.trigger === 'release')
    const shown = releases.slice(0, limit)
    if (releases.length === 0) {
        return (
            <p className={`mt-3 text-sm ${dim}`}>
                No release sign-offs yet. A run started with the release trigger, a product and a version shows up here.
            </p>
        )
    }
    return (
        <>
            <ul className="mt-3 divide-y divide-smoke-200 dark:divide-charcoal-400/40">
                {shown.map((run, i) => {
                    const t = isoSeconds(run.started_at)
                    return (
                        <li key={`${run.run_id}-${i}`} className="py-3 first:pt-1">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="min-w-[8rem] flex-1 truncate">
                                    <span className="font-semibold text-charcoal-800 dark:text-smoke-100">
                                        {run.release?.product ?? 'release'}
                                    </span>{' '}
                                    <span className="font-mono text-sm text-charcoal-800 dark:text-smoke-200">
                                        {run.release?.version ?? '—'}
                                    </span>
                                </span>
                                <RunChip run={run} />
                                <GithubRunLink run={run} />
                                <RunStatusPill status={run.status} />
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="w-28 shrink-0">
                                    <CountsBar counts={run.totals} />
                                </span>
                                <CountsText counts={run.totals} />
                                <span
                                    className={`ml-auto text-[11px] ${dim}`}
                                    title={t != null ? new Date(t * 1000).toLocaleString() : undefined}
                                >
                                    {t != null ? `${dateUtc(t)} · ${formatRelative(t)}` : '—'} · {run.target_env}
                                </span>
                            </div>
                        </li>
                    )
                })}
            </ul>
            {releases.length > shown.length && (
                <p className={`mt-2 text-[11px] ${dim}`}>
                    {releases.length - shown.length} older sign-offs are in the runs table below.
                </p>
            )}
        </>
    )
}
