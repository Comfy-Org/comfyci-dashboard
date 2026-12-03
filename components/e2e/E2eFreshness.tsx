import React from 'react'
import { formatRelative, hoursSince } from '../../utils/time'

/** The schedule runs the smoke subset every 4 hours: a day without a run means it has stopped. */
const STALE_HOURS = 24

/**
 * Freshness strip for the E2E tab, as All Results has one per lane: the latest run's
 * age, amber once no run has started for a day, or while no run is published.
 */
export const E2eFreshness: React.FC<{
    /** Start of the newest run, unix seconds; null when index.json lists none. */
    latestTs: number | null
    /** index.json's updated_at, unix seconds. */
    updatedTs: number | null
    /** Shown after the age, e.g. the scope of the page. */
    note?: React.ReactNode
}> = ({ latestTs, updatedTs, note }) => {
    const stale = latestTs != null && hoursSince(latestTs) > STALE_HOURS
    const warn = latestTs == null || stale
    return (
        <div
            role={warn ? 'alert' : 'status'}
            className={`mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-4 py-2.5 text-sm ${
                warn
                    ? 'border-amber-500/40 bg-amber-500/[0.08] text-amber-700 dark:text-amber-400'
                    : 'border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-400'
            }`}
        >
            <span className={`h-2 w-2 shrink-0 rounded-full ${warn ? 'bg-amber-400' : 'bg-emerald-500'}`} />
            {latestTs != null ? (
                <span>
                    <span className="font-semibold">Latest run {formatRelative(latestTs)}</span>
                    <span className="text-charcoal-800/70 dark:text-smoke-200/70">
                        {' '}
                        · {new Date(latestTs * 1000).toLocaleString()}
                    </span>
                </span>
            ) : (
                <span className="font-semibold">No runs published yet</span>
            )}
            {stale && (
                <span>— no run in the last {STALE_HOURS} h; the schedule runs the smoke subset every 4 hours</span>
            )}
            {note && <span className="text-charcoal-800/70 dark:text-smoke-200/70">{note}</span>}
            {updatedTs != null && (
                <span className="ml-auto text-[11px] text-charcoal-800/60 dark:text-smoke-200/60">
                    index updated {formatRelative(updatedTs)}
                </span>
            )}
        </div>
    )
}
