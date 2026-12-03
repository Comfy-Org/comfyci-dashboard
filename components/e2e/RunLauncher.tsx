import Link from 'next/link'
import React from 'react'
import { FiExternalLink } from 'react-icons/fi'
import { Surface, SectionTitle } from '../Surface'
import { CopyButton } from './CopyButton'
import { E2eStatusPill, RunStatusPill, dim } from './E2eStatus'
import { RUN_WORKFLOW_URL, areaHref, dispatchCommand } from '../../src/e2e/client'
import { countsStatus, coverageArea, isoSeconds, plural, ranArea, runArea } from '../../src/e2e/results'
import type { E2eCoverage, E2eRunSummary } from '../../src/e2e/types'
import { formatRelative } from '../../utils/time'

/** When a run started, relative, with the exact time in the tooltip. */
const Ago: React.FC<{ run: E2eRunSummary | undefined }> = ({ run }) => {
    const t = run ? isoSeconds(run.started_at) : null
    return (
        <span
            className={`text-[11px] tabular-nums ${dim}`}
            title={t != null ? new Date(t * 1000).toLocaleString() : undefined}
        >
            {t != null ? formatRelative(t) : 'never run'}
        </span>
    )
}

const Row: React.FC<{
    name: React.ReactNode
    sub: string
    status: React.ReactNode
    run: E2eRunSummary | undefined
    command: string
    what: string
}> = ({ name, sub, status, run, command, what }) => (
    <li className="flex items-center gap-3 py-2.5">
        <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-charcoal-800 dark:text-smoke-100">{name}</div>
            <div className={`truncate text-[11px] ${dim}`}>{sub}</div>
        </div>
        <div className="hidden shrink-0 flex-col items-end gap-0.5 sm:flex">
            {status ?? <span className={`text-[11px] ${dim}`}>—</span>}
            <Ago run={run} />
        </div>
        <CopyButton text={command} label={`Copy the command that runs ${what}`} />
    </li>
)

/**
 * One row per way to run the suite: everything, the smoke subset, and each area that has
 * tests. Each row shows how its latest run went and copies the command that starts the
 * next one. The dashboard holds no token, so it can't start a run itself: the command goes
 * in a terminal with the GitHub CLI, or the same inputs go in GitHub's form.
 */
export const RunLauncher: React.FC<{
    areas: string[]
    coverage: E2eCoverage | null | undefined
    /** index.json's runs, newest first. */
    runs: E2eRunSummary[]
    className?: string
}> = ({ areas, coverage, runs, className = '' }) => {
    const latestFull = runs.find((r) => r.selection === 'full')
    const latestSmoke = runs.find((r) => r.selection === 'smoke')
    // Areas with a test: a catalog case with a test, or a run that tested the area.
    const runnable = areas.filter(
        (a) => (coverageArea(coverage, a)?.cases ?? []).some((c) => c.test_count > 0) || runs.some((r) => ranArea(r, a))
    )
    return (
        <Surface className={`p-5 ${className}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <SectionTitle>Run the suite</SectionTitle>
                <a
                    href={RUN_WORKFLOW_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-sapphire-700 dark:text-electric hover:underline"
                >
                    Open the workflow on GitHub
                    <FiExternalLink className="h-3 w-3" aria-hidden />
                </a>
            </div>
            <p className={`mt-2 text-xs ${dim}`}>
                Copy a row’s command and run it in a terminal with the GitHub CLI, or open the workflow on GitHub and
                pick the same inputs there. The results show up here once the run is published.
            </p>
            <ul className="mt-2 divide-y divide-smoke-200 dark:divide-charcoal-400/40">
                <Row
                    name="All areas"
                    sub="the full suite"
                    status={latestFull && <RunStatusPill status={latestFull.status} />}
                    run={latestFull}
                    command={dispatchCommand()}
                    what="the full suite"
                />
                <Row
                    name="Smoke"
                    sub="the @smoke tests of every area"
                    status={latestSmoke && <RunStatusPill status={latestSmoke.status} />}
                    run={latestSmoke}
                    command={dispatchCommand({ smoke: true })}
                    what="the smoke tests"
                />
                {runnable.map((area) => {
                    const cov = coverageArea(coverage, area)
                    const latest = runs.find((r) => ranArea(r, area))
                    const status = latest ? countsStatus(runArea(latest, area)) : null
                    const tests = (cov?.cases ?? []).reduce((n, c) => n + (c.test_count > 0 ? c.test_count : 0), 0)
                    return (
                        <Row
                            key={area}
                            name={
                                <Link
                                    href={areaHref(area)}
                                    className="hover:text-sapphire-700 dark:hover:text-electric hover:underline"
                                >
                                    {cov?.title || area}
                                </Link>
                            }
                            sub={
                                [cov?.prefix, tests ? plural(tests, 'test') : null].filter(Boolean).join(' · ') || area
                            }
                            status={status && <E2eStatusPill status={status} />}
                            run={latest}
                            command={dispatchCommand({ area })}
                            what={`the ${cov?.title || area} area`}
                        />
                    )
                })}
            </ul>
        </Surface>
    )
}
