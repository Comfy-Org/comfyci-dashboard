import { Tooltip } from 'flowbite-react'
import React from 'react'
import { FiExternalLink, FiPlay } from 'react-icons/fi'
import { CopyableCommand } from '../ReblessCallout'
import { Surface, SectionTitle } from '../Surface'
import { dim } from './E2eStatus'
import { RUN_WORKFLOW_URL, SUITE_REPO, SUITE_REPO_NAME, runCommand } from '../../src/e2e/client'

const HELP =
    'Opens the regression workflow on GitHub. GitHub asks you to sign in (the suite repo is internal), then to pick the inputs, such as the area, before you start the run.'

/**
 * The suite's run workflow on GitHub. The dashboard has no backend and holds no token:
 * GitHub handles the sign-in and the inputs, and the run's results show up here once the
 * worker has published them.
 */
export const RunNowButton: React.FC<{ className?: string }> = ({ className = '' }) => (
    <Tooltip content={<span className="block max-w-xs text-xs font-normal">{HELP}</span>} placement="bottom">
        <a
            href={RUN_WORKFLOW_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex h-9 items-center gap-2 rounded-lg bg-electric px-4 text-sm font-bold text-ink-900 shadow-sm transition hover:shadow-glow focus:outline-none focus:ring-2 focus:ring-electric/40 ${className}`}
        >
            <FiPlay className="h-3.5 w-3.5" aria-hidden />
            Run now
            <FiExternalLink className="h-3.5 w-3.5 opacity-60" aria-hidden />
        </a>
    </Tooltip>
)

/** The help line for touch screens, where the button's tooltip never shows. */
export const RunNowHelp: React.FC<{ className?: string }> = ({ className = '' }) => (
    <p className={`text-[11px] ${dim} ${className}`}>GitHub asks you to sign in and to pick the inputs.</p>
)

/** Run now, what it does, and the same run from a terminal. */
export const RunNowPanel: React.FC<{ area?: string; className?: string }> = ({ area, className = '' }) => (
    <Surface className={`p-5 ${className}`}>
        <SectionTitle>Run the suite</SectionTitle>
        <p className={`mt-2 text-sm ${dim}`}>
            Runs start from the{' '}
            <a
                href={RUN_WORKFLOW_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-sapphire-700 dark:text-electric hover:underline"
            >
                regression workflow
            </a>{' '}
            of{' '}
            <a
                href={SUITE_REPO}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-xs hover:underline"
            >
                {SUITE_REPO_NAME}
            </a>
            . GitHub asks you to sign in and to pick the inputs; the results appear here when the run is published.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
            <RunNowButton />
        </div>
        <p className={`mt-4 text-[11px] ${dim}`}>Or from a terminal, with the GitHub CLI:</p>
        <div className="mt-1.5">
            <CopyableCommand command={runCommand(area)} wrap />
        </div>
    </Surface>
)
