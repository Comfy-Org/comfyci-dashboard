import React from 'react'
import { FiActivity, FiCheckCircle, FiLayers, FiTag } from 'react-icons/fi'
import { CopyableCommand } from '../ReblessCallout'
import { Surface } from '../Surface'
import { dim } from './E2eStatus'
import { RunNowButton, RunNowHelp } from './RunNow'
import { SUITE_REPO, SUITE_REPO_NAME, runCommand } from '../../src/e2e/client'

const PREVIEW = [
    {
        icon: FiLayers,
        title: 'Coverage per area',
        text: 'Automated against required cases, from each area’s catalog.',
    },
    {
        icon: FiCheckCircle,
        title: 'Every run',
        text: 'Passed, failed, flaky, skipped and blocked tests, with each area’s history.',
    },
    {
        icon: FiTag,
        title: 'Release sign-offs',
        text: 'The runs that sign off a product release, with their verdicts.',
    },
]

/**
 * Nothing is published under e2e/ yet: the state the tab is in until the suite's first
 * run. It says when results will appear and how to start a run now.
 */
export const E2eEmpty: React.FC<{ area?: string }> = ({ area }) => (
    <Surface className="brand-aura flex flex-col items-center px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-smoke-300 dark:border-charcoal-400/60 bg-smoke-200/60 dark:bg-charcoal-700/60 text-sapphire-700 dark:text-electric">
            <FiActivity className="h-6 w-6" aria-hidden />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-charcoal-800 dark:text-white">No E2E results yet</h2>
        <p className={`mt-1 max-w-xl text-sm ${dim}`}>
            Results appear here after the first scheduled run of{' '}
            <a
                href={SUITE_REPO}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-xs hover:underline"
            >
                {SUITE_REPO_NAME}
            </a>{' '}
            publishes them. Each run writes its summary and the catalog’s coverage, and this page reads them from the
            worker repo’s results branch.
        </p>
        <div className="mt-5 flex flex-col items-center gap-1.5">
            <RunNowButton />
            <RunNowHelp />
        </div>
        <div className="mt-5 w-full max-w-2xl text-left">
            <p className={`mb-1.5 text-[11px] ${dim}`}>Or from a terminal, with the GitHub CLI:</p>
            <CopyableCommand command={runCommand(area)} wrap />
        </div>
        <ul className="mt-8 grid w-full max-w-3xl grid-cols-1 gap-3 text-left sm:grid-cols-3">
            {PREVIEW.map(({ icon: Icon, title, text }) => (
                <li
                    key={title}
                    className="rounded-xl border border-dashed border-smoke-300 dark:border-charcoal-400/60 px-4 py-3"
                >
                    <div className="flex items-center gap-2 text-sm font-semibold text-charcoal-800 dark:text-smoke-100">
                        <Icon className="h-4 w-4 text-ash-500 dark:text-smoke-700" aria-hidden />
                        {title}
                    </div>
                    <p className={`mt-1 text-xs ${dim}`}>{text}</p>
                </li>
            ))}
        </ul>
    </Surface>
)
