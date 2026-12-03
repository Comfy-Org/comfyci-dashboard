import Link from 'next/link'
import React from 'react'
import { StatusPill } from '../StatusButton'
import { isE2eRunId, runHref } from '../../src/e2e/client'
import { STATUS_ORDER, countsStatus, isoSeconds, runArea, selectionLabel, triggerLabel } from '../../src/e2e/results'
import type { E2eCounts, E2eRunStatus, E2eRunSummary, E2eTestStatus } from '../../src/e2e/types'
import { dateUtc } from '../../utils/time'

export const dim = 'text-ash-500 dark:text-smoke-800'

/** Words, pill colour, bar and chart colours, and hover text per test outcome. */
export const STATUS_META: Record<
    E2eTestStatus,
    { text: string; pill: string; bar: string; fill: string; tone: string; title: string }
> = {
    passed: {
        text: 'Passed',
        pill: 'green',
        bar: 'bg-emerald-500',
        fill: '#10b981',
        tone: 'text-emerald-600 dark:text-emerald-400',
        title: 'Passed',
    },
    failed: {
        text: 'Failed',
        pill: 'red',
        bar: 'bg-red-500',
        fill: '#ef4444',
        tone: 'text-red-600 dark:text-red-400',
        title: 'Failed: an assertion or a timeout',
    },
    flaky: {
        text: 'Flaky',
        pill: 'plum',
        bar: 'bg-plum-400',
        fill: '#8d7fc5',
        tone: 'text-plum-600 dark:text-plum-300',
        title: 'Passed, but only on a retry',
    },
    blocked: {
        text: 'Blocked',
        pill: 'amber',
        bar: 'bg-amber-400',
        fill: '#fbbf24',
        tone: 'text-amber-600 dark:text-amber-400',
        title: 'Could not run: a missing account or env var, a deploy mid-run, or the environment was down',
    },
    skipped: {
        text: 'Skipped',
        pill: 'neutral',
        bar: 'bg-smoke-500 dark:bg-charcoal-100',
        fill: '#a0a0a0',
        tone: 'text-ash-500 dark:text-smoke-700',
        title: 'Skipped',
    },
}

const RUN_TITLE: Record<E2eRunStatus, string> = {
    passed: 'Every test passed (a flaky test passed on a retry)',
    failed: 'At least one test failed',
    blocked: 'Nothing failed, but at least one test could not run',
}

/** A test, case or area outcome as a pill. */
export const E2eStatusPill: React.FC<{ status: E2eTestStatus; title?: string }> = ({ status, title }) => {
    const meta = STATUS_META[status] ?? { text: status, pill: 'default', title: status }
    return <StatusPill text={meta.text} status={meta.pill} title={title ?? meta.title} />
}

/** A run's verdict as a pill. */
export const RunStatusPill: React.FC<{ status: E2eRunStatus; title?: string }> = ({ status, title }) => (
    <E2eStatusPill status={status} title={title ?? RUN_TITLE[status] ?? status} />
)

const count = (c: Partial<E2eCounts> | null | undefined, s: E2eTestStatus) => Math.max(0, c?.[s] ?? 0)

/** "12 passed · 2 failed": every outcome with a count, for hover text. */
export const countsTitle = (c: Partial<E2eCounts> | null | undefined) =>
    STATUS_ORDER.filter((s) => count(c, s) > 0)
        .map((s) => `${count(c, s)} ${s}`)
        .join(' · ') || 'no tests'

/**
 * Outcomes of a set of tests as one stacked bar, in the order passed, failed, flaky,
 * blocked, skipped. An empty set is the bare track.
 */
export const CountsBar: React.FC<{ counts: Partial<E2eCounts> | null | undefined; className?: string }> = ({
    counts,
    className = '',
}) => {
    const total = STATUS_ORDER.reduce((sum, s) => sum + count(counts, s), 0)
    return (
        <div
            role="img"
            aria-label={countsTitle(counts)}
            title={countsTitle(counts)}
            className={`flex h-2 w-full gap-px overflow-hidden rounded-full bg-smoke-300 dark:bg-charcoal-400/50 ${className}`}
        >
            {total > 0 &&
                STATUS_ORDER.filter((s) => count(counts, s) > 0).map((s) => (
                    <span
                        key={s}
                        className={`h-full ${STATUS_META[s].bar}`}
                        style={{ width: `${(count(counts, s) / total) * 100}%` }}
                    />
                ))}
        </div>
    )
}

/** "12 passed · 2 failed · 1 blocked" with each number in its outcome's colour; zero counts are left out. */
export const CountsText: React.FC<{
    counts: Partial<E2eCounts> | null | undefined
    className?: string
    /** Show passed and failed even at zero. */
    always?: E2eTestStatus[]
}> = ({ counts, className = '', always = ['passed', 'failed'] }) => {
    const shown = STATUS_ORDER.filter((s) => count(counts, s) > 0 || always.includes(s))
    return (
        <span className={`inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${dim} ${className}`}>
            {shown.map((s, i) => (
                <span key={s} className="whitespace-nowrap">
                    {i > 0 && (
                        <span aria-hidden className="mr-2 opacity-60">
                            ·
                        </span>
                    )}
                    <span className={`font-semibold tabular-nums ${count(counts, s) > 0 ? STATUS_META[s].tone : ''}`}>
                        {count(counts, s)}
                    </span>{' '}
                    {s}
                </span>
            ))}
        </span>
    )
}

/** Key for bars and strips: one swatch per outcome. */
export const StatusLegend: React.FC<{ kinds?: E2eTestStatus[]; none?: string; className?: string }> = ({
    kinds = STATUS_ORDER,
    none,
    className = '',
}) => (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-[11px] ${dim} ${className}`}>
        {kinds.map((k) => (
            <li key={k} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-[3px] ${STATUS_META[k].bar}`} />
                {k}
            </li>
        ))}
        {none && (
            <li className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-smoke-300 dark:bg-charcoal-400/50" />
                {none}
            </li>
        )}
    </ul>
)

/** "3 Dec 14:05 UTC · Scheduled · Smoke · 12 passed · 1 failed": a run's hover text. */
export function runTitle(run: E2eRunSummary, counts: Partial<E2eCounts> | null | undefined): string {
    const t = isoSeconds(run.started_at)
    const when = t != null ? `${dateUtc(t)} ${new Date(t * 1000).toISOString().slice(11, 16)} UTC` : 'unknown time'
    const release = run.release ? ` ${run.release.product} ${run.release.version}` : ''
    return [
        `Run ${run.run_id} · ${when}`,
        `${triggerLabel(run.trigger)}${release} · ${selectionLabel(run.selection)} · ${run.target_env}`,
        countsTitle(counts),
    ].join('\n')
}

/**
 * The last `slots` runs as a row of bars, oldest to newest, each coloured by its outcome
 * (for one area when `area` is given) and linking to its run page. Slots without a run
 * stay as faint placeholders, so every strip has the same length.
 */
export const RunStrip: React.FC<{ runs: E2eRunSummary[]; area?: string; slots?: number; className?: string }> = ({
    runs,
    area,
    slots = 30,
    className = '',
}) => {
    const shown = runs.slice(0, slots).reverse()
    const empty = Math.max(0, slots - shown.length)
    const bar = 'h-6 min-w-[3px] flex-1 rounded-[2px]'
    return (
        <div className={`flex items-end gap-[3px] ${className}`} role="list" aria-label="Recent runs, oldest to newest">
            {Array.from({ length: empty }, (_, i) => (
                <span key={`empty-${i}`} aria-hidden className={`${bar} bg-smoke-200 dark:bg-charcoal-400/30`} />
            ))}
            {shown.map((run, i) => {
                const counts = area ? runArea(run, area) : run.totals
                const status = countsStatus(counts) ?? 'skipped'
                const title = runTitle(run, counts)
                const cls = `${bar} ${STATUS_META[status].bar} transition-opacity hover:opacity-70`
                return isE2eRunId(run.run_id) ? (
                    <Link
                        key={`${run.run_id}-${i}`}
                        role="listitem"
                        href={runHref(run.run_id)}
                        title={title}
                        aria-label={title}
                        className={cls}
                    />
                ) : (
                    <span key={`${run.run_id}-${i}`} role="listitem" title={title} aria-label={title} className={cls} />
                )
            })}
        </div>
    )
}

/** Automated against required cases as a thin bar in the brand accent. */
export const CoverageBar: React.FC<{ automated: number; required: number; className?: string }> = ({
    automated,
    required,
    className = '',
}) => {
    const share = required > 0 ? Math.min(1, Math.max(0, automated / required)) : 0
    return (
        <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={required}
            aria-valuenow={automated}
            aria-label={`${automated} of ${required} required cases automated`}
            className={`h-2 w-full overflow-hidden rounded-full bg-smoke-300 dark:bg-charcoal-400/50 ${className}`}
        >
            <div
                className="h-full rounded-full bg-sapphire-700 dark:bg-electric"
                style={{ width: `${share * 100}%` }}
            />
        </div>
    )
}

/** A row of toggle pills, the Waterfall's filter bar: one active, each with its count. */
export function FilterPills<T extends string>({
    label,
    options,
    value,
    onChange,
}: {
    label: string
    options: { id: T; label: string; title: string; count: number }[]
    value: T
    onChange: (id: T) => void
}) {
    return (
        <div
            role="group"
            aria-label={label}
            className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-smoke-300 dark:border-charcoal-400/60 bg-smoke-200/60 dark:bg-charcoal-700/60 p-1"
        >
            {options.map((o) => {
                const active = o.id === value
                return (
                    <button
                        key={o.id}
                        type="button"
                        aria-pressed={active}
                        title={o.title}
                        onClick={() => onChange(o.id)}
                        className={[
                            'whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                            active
                                ? 'bg-electric text-ink-900 shadow-sm'
                                : 'text-ash-500 dark:text-smoke-700 hover:text-charcoal-800 dark:hover:text-white',
                        ].join(' ')}
                    >
                        {o.label} <span className="tabular-nums opacity-70">{o.count}</span>
                    </button>
                )
            })}
        </div>
    )
}

/** Breadcrumb above a page title, as on the commit page. */
export const Breadcrumb: React.FC<{ items: { label: React.ReactNode; href?: string; mono?: boolean }[] }> = ({
    items,
}) => (
    <nav aria-label="Breadcrumb" className={`mb-3 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs ${dim}`}>
        {items.map((item, i) => {
            const last = i === items.length - 1
            const cls = item.mono ? 'font-mono' : 'font-medium'
            return (
                <React.Fragment key={i}>
                    {i > 0 && <span aria-hidden>/</span>}
                    {item.href && !last ? (
                        <Link
                            href={item.href}
                            className={`${cls} hover:text-sapphire-700 dark:hover:text-electric hover:underline`}
                        >
                            {item.label}
                        </Link>
                    ) : (
                        <span
                            aria-current={last ? 'page' : undefined}
                            className={`${cls} ${last ? 'text-charcoal-800 dark:text-smoke-200' : ''}`}
                        >
                            {item.label}
                        </span>
                    )}
                </React.Fragment>
            )
        })}
    </nav>
)
