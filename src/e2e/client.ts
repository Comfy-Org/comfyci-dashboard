// Read-only client for the E2E tab. The data is static JSON: Comfy-Org/regression-test-suite
// publishes its run summaries and coverage on its (internal) `results` branch, and the
// worker repo mirrors them under e2e/ on its public `results` branch, next to the
// regression and frontend results: no token, no GitHub API calls from the browser. Set
// NEXT_PUBLIC_E2E_BASE to another prefix (a local static server with sample files, or a
// GCS URL once results move there).
import { useQueries } from '@tanstack/react-query'
import { checked, staticQueryFor, useStaticJsonFor } from '../regression/client'
import { isCommitSha, isPathSegment, shellQuote } from '../regression/validate'
import type { E2eCoverage, E2eIndex, E2eRun, E2eRunSummary } from './types'

export const E2E_BASE =
    process.env.NEXT_PUBLIC_E2E_BASE || 'https://raw.githubusercontent.com/Comfy-Org/comfyci-runpod-worker/results/e2e'

export const SUITE_REPO_NAME = 'Comfy-Org/regression-test-suite'
export const SUITE_REPO = `https://github.com/${SUITE_REPO_NAME}`
const RUN_WORKFLOW_FILE = 'regression.yml'
/** The suite's run workflow: GitHub asks for a sign-in (the repo is internal), then for the inputs. */
export const RUN_WORKFLOW_URL = `${SUITE_REPO}/actions/workflows/${RUN_WORKFLOW_FILE}`

// ── Shape checks ──
// Route params and the published JSON both end up in fetch paths, page links and the
// copyable command, so each value is checked against its own shape first; one that fails
// is shown as plain text and never fetched or linked.

/** An area id: the folder name under areas/, e.g. "billing" or "workspaces-teams". */
export const isAreaId = (value: unknown): value is string =>
    typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value)

/** A run id: the file name under runs/ (a GitHub run id, or a local run's name). */
export const isE2eRunId = (value: unknown): value is string => isPathSegment(value)

/** A catalog case id, <PREFIX>(-GROUP)*-NNN, e.g. "BILL-TOPUP-001". */
export const isCaseId = (value: unknown): value is string =>
    typeof value === 'string' && /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d{3,}$/.test(value)

// ── Hooks ──
// Every file may be absent until the suite's first run has been published: data is
// `null` then, never an error.

const runPath = (id: string | undefined) => `runs/${checked('run id', id, isE2eRunId)}.json`

export const useE2eIndex = () => useStaticJsonFor<E2eIndex>(E2E_BASE, 'e2e-index', () => 'index.json', true)

export const useE2eCoverage = () => useStaticJsonFor<E2eCoverage>(E2E_BASE, 'e2e-coverage', () => 'coverage.json', true)

/** One run's full summary, tests included. */
export const useE2eRun = (id: string | undefined) =>
    useStaticJsonFor<E2eRun>(E2E_BASE, 'e2e-run', () => runPath(id), !!id)

/** Several runs at once (an area page reads its recent runs' tests); shares the cache with useE2eRun. */
export const useE2eRuns = (ids: string[]) =>
    useQueries({
        queries: ids.map((id) => staticQueryFor<E2eRun>(E2E_BASE, 'e2e-run', () => runPath(id))),
    })

/**
 * Why a published file cannot be read, or null when it can: a schema this page does not
 * know is reported rather than guessed at.
 */
export function schemaProblem(file: string, data: { schema?: unknown } | null | undefined): Error | null {
    if (data == null || data.schema === 1) return null
    return new Error(`${file} has schema ${String(data.schema)}; this page reads schema 1`)
}

// ── Links ──

const RUN_URL = /^https:\/\/github\.com\/Comfy-Org\/regression-test-suite\/actions\/runs\/\d+(?:\/attempts\/\d+)?$/

/**
 * The run's page on GitHub: its published run_url, only when that is the suite's run
 * page. A local run publishes none (null), and then nothing links to GitHub.
 */
export const githubRunUrl = (run: Pick<E2eRunSummary, 'run_url'>): string | null =>
    typeof run.run_url === 'string' && RUN_URL.test(run.run_url) ? run.run_url : null

export const suiteCommitUrl = (sha: unknown): string | null => (isCommitSha(sha) ? `${SUITE_REPO}/commit/${sha}` : null)

/** Link to an area's page; the caller checks the id with isAreaId first. */
export const areaHref = (area: string) => `/e2e/${encodeURIComponent(area)}`

/** Link to a run's page; the caller checks the id with isE2eRunId first. */
export const runHref = (id: string) => `/e2e/run/${encodeURIComponent(id)}`

/** Element id of a case's row on its area page, for #fragment links from a run. */
export const caseAnchor = (id: string) => `case-${id}`

// ── Commands ──
// Copyable GitHub CLI commands. The dashboard can't start a run itself (it holds no token),
// so each "run" is a command to paste into a terminal. Every value is shape-checked and
// goes through shellQuote.

const GH_REPO = `--repo ${SUITE_REPO_NAME}`

/** The suite refuses a longer grep (MAX_GREP_LENGTH in its scripts/ci/plan.ts). */
const MAX_GREP = 300

/**
 * The command that starts a run: one area, or all of them without one; only the @smoke
 * subset; or only the tests whose title or tags match `grep`.
 */
export function dispatchCommand({ area, smoke = false, grep }: { area?: string; smoke?: boolean; grep?: string } = {}) {
    const args = [
        `gh workflow run ${RUN_WORKFLOW_FILE} ${GH_REPO}`,
        `-f area=${shellQuote(isAreaId(area) ? area : 'all')}`,
    ]
    if (smoke) args.push('-f selection=smoke')
    if (grep) args.push(`-f grep=${shellQuote(grep)}`)
    return args.join(' ')
}

/** The command that starts a run of one area; billing stands in as the example without one. */
export const runCommand = (area?: string) => dispatchCommand({ area: isAreaId(area) ? area : 'billing' })

/**
 * A grep that matches exactly these case tags, and not a longer id that starts the same
 * way (@BILL-TOPUP-001 is not @BILL-TOPUP-0011); null when there are none, or when it
 * would be longer than the suite accepts.
 */
export function casesGrep(ids: string[]): string | null {
    const unique = Array.from(new Set(ids.filter(isCaseId))).sort()
    if (unique.length === 0) return null
    const grep = unique.map((id) => `@${id}(?![\\w-])`).join('|')
    return grep.length <= MAX_GREP ? grep : null
}

/** A run's id on GitHub: only for a run whose run_url is the suite's run page, never a local run. */
export const githubRunId = (run: Pick<E2eRunSummary, 'run_id' | 'run_url'>): string | null =>
    githubRunUrl(run) && /^\d+$/.test(run.run_id) ? run.run_id : null

/** The log of a GitHub run's failed steps. */
export const runLogCommand = (runId: string) => `gh run view ${shellQuote(runId)} ${GH_REPO} --log-failed`

/** Re-runs a GitHub run's failed jobs, and the report job after them. */
export const rerunFailedCommand = (runId: string) => `gh run rerun ${shellQuote(runId)} ${GH_REPO} --failed`
