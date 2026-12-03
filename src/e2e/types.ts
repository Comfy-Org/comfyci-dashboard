// Shapes published by Comfy-Org/regression-test-suite: `pnpm coverage` writes
// coverage.json and `pnpm summarize` writes summary.json (schema 1 of both). The suite's
// CI keeps them on its orphan `results` branch, and comfyci-runpod-worker mirrors that
// tree under e2e/ on its own public `results` branch, re-validating every file against
// the allowlist and dropping unknown keys:
//
//   e2e/index.json          E2eIndex: every run's summary without `tests`, newest first, at most 500
//   e2e/coverage.json       E2eCoverage: the latest coverage.json from main
//   e2e/runs/<run_id>.json  E2eRun: one run's full summary.json
//
// Timestamps are ISO 8601 strings. Nothing here carries error messages, stack traces,
// emails, workspace ids or URLs other than `run_url`: the summary is an allowlist.

/** Version of every file below; a reader that sees another value must not guess at the shape. */
export type E2eSchema = 1

// ── Runs: summary.json, index.json ──

/**
 * How the run was started (E2E_TRIGGER): the cron schedule, a manual workflow_dispatch,
 * a release sign-off, a label-gated pull request run, or a run on someone's machine.
 */
export type E2eTrigger = 'schedule' | 'dispatch' | 'release' | 'pr' | 'local'

/** Which tests ran (E2E_SELECTION): every test, the `@smoke` subset, or a custom filter. */
export type E2eSelection = 'full' | 'smoke' | 'custom'

/** A run's verdict: `failed` if any test failed; else `blocked` if any was blocked; else `passed`. */
export type E2eRunStatus = 'passed' | 'failed' | 'blocked'

/**
 * One test's outcome. `flaky` passed on a retry; `blocked` could not run for a reason
 * outside the product (a missing account or env var, the deployment changing mid-run,
 * the environment being unreachable), as the fixtures' error markers say.
 */
export type E2eTestStatus = 'passed' | 'failed' | 'flaky' | 'skipped' | 'blocked'

/**
 * Why a test did not pass. `assertion` and `timeout` are failures; `infra`, `env-missing`
 * and `deploy-changed` come from the `[e2e:*]` markers and go with `blocked`.
 */
export type E2eFailureCategory = 'assertion' | 'timeout' | 'infra' | 'env-missing' | 'deploy-changed'

/** Test counts by outcome; `total` is their sum. */
export interface E2eCounts {
    total: number
    passed: number
    failed: number
    flaky: number
    skipped: number
    blocked: number
}

/** One area's share of a run: its test counts, wall time, and its coverage when the run started. */
export interface E2eRunArea extends E2eCounts {
    duration_ms: number
    /** Required, active cases in the area's catalog. */
    required: number
    /** Of those, the cases at least one test carries the tag of. */
    automated: number
    /** automated / required as a percentage with one decimal (0 to 100); null when `required` is 0. */
    coverage_pct: number | null
}

/** The product release a `trigger: release` run signs off. */
export interface E2eRelease {
    /** e.g. "cloud". */
    product: string
    /** e.g. "1.52.0". */
    version: string
}

/** One Playwright test of a run. */
export interface E2eTest {
    /** Area folder, e.g. "billing". */
    area: string
    /** User-type folder, e.g. "personal-topup"; null for a spec outside a user-type folder. */
    user_type: string | null
    /** Spec file stem, e.g. "topup-saved-card"; null for a spec outside a user-type folder. */
    use_case: string | null
    /** Path in the suite repo, e.g. "areas/billing/personal-topup/topup-saved-card.spec.ts". */
    file: string
    /** The test's title (emails are redacted by summarize). */
    title: string
    /** Catalog case ids the test is tagged with, e.g. ["BILL-TOPUP-001"]; at least one. */
    case_ids: string[]
    /** Its other tags, e.g. ["@smoke"] or ["@slow"]. */
    tags: string[]
    status: E2eTestStatus
    duration_ms: number
    /** Retries it took; a flaky test has at least one. */
    retries: number
    /** Set when the test did not pass; null otherwise. */
    failure_category: E2eFailureCategory | null
}

/** summary.json without `tests`: what index.json lists per run. */
export interface E2eRunSummary {
    schema: E2eSchema
    /** GITHUB_RUN_ID: the file name under runs/. */
    run_id: string
    run_attempt: number
    /** https://github.com/Comfy-Org/regression-test-suite/actions/runs/<id>; null for a local run. */
    run_url: string | null
    trigger: E2eTrigger
    selection: E2eSelection
    /** Set on release runs only. */
    release: E2eRelease | null
    /** E2E_TARGET_ENV: "staging" (default) or "testcloud". */
    target_env: string
    /** The suite commit that ran. */
    suite_sha: string
    /** The product commit deployed to the target when the run started; null when unknown. */
    deployed_sha: string | null
    started_at: string
    finished_at: string
    status: E2eRunStatus
    totals: E2eCounts
    /** Areas that ran, keyed by area id. */
    areas: Record<string, E2eRunArea>
}

/** runs/<run_id>.json: the full summary.json of one run. */
export interface E2eRun extends E2eRunSummary {
    tests: E2eTest[]
}

/** index.json: the runs, newest first, at most 500. */
export interface E2eIndex {
    schema: E2eSchema
    updated_at: string
    runs: E2eRunSummary[]
}

// ── Coverage: coverage.json ──

/** required: counts toward coverage once active. optional: tracked, never counted. */
export type E2eCasePriority = 'required' | 'optional'

/** active: shipped and testable. pending-ship: not shipped yet. retired: kept for history. Only active cases count. */
export type E2eCaseStatus = 'active' | 'pending-ship' | 'retired'

/** Coverage numbers, for the suite as a whole or for one area. */
export interface E2eCoverageCounts {
    /** Cases with priority `required` and status `active`. */
    required: number
    /** Of those, the cases at least one test carries the tag of. */
    automated: number
    /** automated / required as a percentage with one decimal (0 to 100); null when `required` is 0. */
    coverage_pct: number | null
    /** Cases with status `pending-ship`, which do not count. */
    pending_ship: number
    /** Active cases with priority `optional`, which do not count. */
    optional: number
    /** Of those, the automated ones. */
    optional_automated: number
}

/** One case of an area's cases.yaml, joined with the tests that carry its tag. */
export interface E2eCoverageCase {
    /** <PREFIX>(-GROUP)*-NNN, e.g. "BILL-TOPUP-001"; unique in the area. */
    id: string
    title: string
    /** Folder under the area, e.g. "personal-topup". */
    user_type: string
    /** Spec file stem under the user type, e.g. "topup-saved-card". */
    use_case: string
    priority: E2eCasePriority
    status: E2eCaseStatus
    /** At least one test carries the case's tag. */
    automated: boolean
    /** Tests that carry the tag. */
    test_count: number
}

/** One area of the catalog: areas/<area>/cases.yaml. */
export interface E2eCoverageArea extends E2eCoverageCounts {
    title: string
    /** Case id prefix, e.g. "BILL". */
    prefix: string
    /** GitHub handles, e.g. ["@marawan206"]. */
    owners: string[]
    cases: E2eCoverageCase[]
}

/** coverage.json: the catalog joined with `playwright test --list` on main. */
export interface E2eCoverage {
    schema: E2eSchema
    generated_at: string
    /** The suite commit the coverage was computed at; null when unknown. */
    suite_sha: string | null
    totals: E2eCoverageCounts
    /** Keyed by area id. */
    areas: Record<string, E2eCoverageArea>
}
