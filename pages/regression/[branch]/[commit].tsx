import { Spinner } from 'flowbite-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import React from 'react'
import { FiChevronLeft, FiChevronRight, FiExternalLink } from 'react-icons/fi'
import { CommitMetaChip } from '../../../components/CommitMetaChip'
import { FetchError } from '../../../components/FetchError'
import { LaneMissingNotice, LanePills } from '../../../components/LaneSelect'
import type { LanePillStatus } from '../../../components/LaneSelect'
import { MetricTable } from '../../../components/MetricTable'
import { RegressionBadge, badgeMeta, displayVerdict, overallDisplay } from '../../../components/RegressionBadge'
import type { DisplayState } from '../../../components/RegressionBadge'
import { ReblessCallout } from '../../../components/ReblessCallout'
import { RegressionSummaryHeader } from '../../../components/RegressionSummaryHeader'
import { SmokeChecks } from '../../../components/SmokeChecks'
import { Surface, SectionTitle } from '../../../components/Surface'
import { TextOutputDiff } from '../../../components/TextOutputDiff'
import { dotKind, entryOverall } from '../../../components/WorkflowDots'
import {
    COMFY_REPO,
    figureUrl,
    goldenOutputUrl,
    outputUrl,
    resolveLane,
    useIndexHead,
    useIndexHeads,
    useIndexShards,
    useLanes,
    useNoiseFloor,
    useRegressionSummary,
    useRunRecord,
    WORKER_REPO,
} from '../../../src/regression/client'
import type { LaneRef } from '../../../src/regression/client'
import { allResultsHref } from '../../../src/regression/branchParam'
import { comparisonKind } from '../../../src/regression/comparison'
import {
    entryTime,
    headMayOmit,
    headWindowStart,
    mergeIndexEntries,
    shardsAround,
} from '../../../src/regression/indexOrder'
import { isLongCadenceLane, isRetiredLane, orderedLaneIds } from '../../../src/regression/lanes'
import { hasRuntimeFacts, readGpu, readRuntime } from '../../../src/regression/runtime'
import type { KernelBackend } from '../../../src/regression/runtime'
import { heldBack, readSmoke } from '../../../src/regression/smoke'
import type {
    CommitMeta,
    IndexEntry,
    IndexHead,
    IndexWorkflowCell,
    LaneInfo,
    RegressionSummary,
    RunEnv,
    WorkflowRegressionResult,
} from '../../../src/regression/types'
import {
    commitPageHref,
    isBranchName,
    isCommitSha,
    isPathSegment,
    isWorkflowId,
    workflowAnchor,
} from '../../../src/regression/validate'
import { formatBytes } from '../../../utils/format'

// The four formats ComfyUI's SaveText node writes. Each one shown costs a request, and a
// second one for the golden's copy when the text differs, so a card shows the first few
// and lists the rest as files.
const TEXT_OUTPUT = /\.(txt|md|json|csv)$/
const MAX_TEXTS = 4

function Figure({ src, caption }: { src: string; caption: string }) {
    const [failed, setFailed] = React.useState(false)
    if (failed) return null
    return (
        <figure className="min-w-0">
            <a href={src} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- figure sizes vary; plain img keeps aspect */}
                <img
                    src={src}
                    alt={caption}
                    onError={() => setFailed(true)}
                    className="max-h-96 w-auto rounded-lg border border-smoke-300 dark:border-charcoal-400/60"
                />
            </a>
            <figcaption className="mt-1 text-[11px] text-ash-500 dark:text-smoke-800">
                {caption}
            </figcaption>
        </figure>
    )
}

function Stat({
    label,
    value,
    title,
}: {
    label: string
    value: React.ReactNode
    /** Shown on hover: where the value comes from, or the detail it leaves out. */
    title?: string
}) {
    return (
        <div className="min-w-0" title={title}>
            <div className="text-[10px] uppercase tracking-wider text-ash-500 dark:text-smoke-800">
                {label}
            </div>
            <div className="font-mono text-xs tabular-nums text-charcoal-800 dark:text-smoke-200">
                {value}
            </div>
        </div>
    )
}

const gb = (mb: number | null | undefined) =>
    mb == null ? null : `${(mb / 1024).toFixed(1)} GB`

const muted = 'text-ash-500 dark:text-smoke-800'
const kernelOn =
    'rounded border border-emerald-600/30 bg-emerald-500/10 px-1.5 leading-5 text-emerald-700 dark:border-emerald-400/30 dark:text-emerald-300'
const kernelOff = `rounded border border-smoke-300 px-1.5 leading-5 dark:border-charcoal-400/60 ${muted}`

/**
 * comfy-kitchen's kernel backends as chips: green for those in use, grey for those that
 * are there and disabled. One that cannot run on this machine (ROCm on an NVIDIA card)
 * says nothing about the run, so it is named only on hover, with comfy-kitchen's reason.
 */
function KernelChips({ kernels }: { kernels: KernelBackend[] }) {
    const shown = kernels.filter((k) => k.state !== 'unavailable')
    return (
        <span className="flex flex-wrap gap-1">
            {shown.map((k) => (
                <span key={k.name} className={k.state === 'on' ? kernelOn : kernelOff}>
                    {k.name}
                    {k.state === 'off' && ' off'}
                </span>
            ))}
            {shown.length === 0 && <span className={muted}>none available</span>}
        </span>
    )
}

const kernelsTitle = (kernels: KernelBackend[]): string => {
    const unavailable = kernels.filter((k) => k.state === 'unavailable')
    const head = 'comfy-kitchen kernel backends, from the ComfyUI startup log'
    if (unavailable.length === 0) return head
    return `${head}. Not available on this machine: ${unavailable
        .map((k) => (k.reason ? `${k.name} (${k.reason})` : k.name))
        .join('; ')}`
}

/** One line of the stats panel; a line with nothing to show is left out. */
function StatRow({ children }: { children: React.ReactNode }) {
    if (React.Children.toArray(children).length === 0) return null
    return <div className="flex flex-wrap gap-x-6 gap-y-2 py-2.5">{children}</div>
}

// How a workflow result reads on this page once the index entry's drift info is folded
// in. Only the index knows whether the previous run failed against the same golden, so
// without an entry a failing run reads as a regression even when its output is
// bit-identical to the previous run's (a re-blessed golden produces exactly that); the
// summary line still says the output is unchanged. A smoke-level failure needs no index:
// it is standing when the workflow's result before it had failed too, the rule the
// worker's index uses, so a summary that is not indexed does not show it as new.
function workflowState(
    result: WorkflowRegressionResult,
    cell: IndexWorkflowCell | undefined,
    goldenSha: string | null | undefined
): DisplayState {
    const standing = result.level === 'smoke' && result.prior_verdict === 'fail'
    const state = displayVerdict(
        result.verdict,
        cell?.sha ?? result.output_sha256,
        goldenSha,
        cell ? cell.d : standing ? 'inherited' : null,
        result.level
    )
    return result.worker_status === 'not_reached' ? { ...state, notReached: true } : state
}

const NO_NAMES: ReadonlySet<string> = new Set()
// Amber for what is not a failure but qualifies a verdict: a workflow that was not tested.
const warnNote = 'text-amber-700 dark:text-amber-400'

function WorkflowCard({
    branch,
    commit,
    lane,
    result,
    state,
    summaryEnv,
    retired,
}: {
    branch: string
    commit: string
    lane: LaneRef
    result: WorkflowRegressionResult
    state: DisplayState
    summaryEnv?: RunEnv | null
    /** The lane no longer runs, so there is nothing to re-bless on it. */
    retired: boolean
}) {
    const { data: run } = useRunRecord(branch, commit, result.workflow_id, lane)
    const { data: prevRun } = useRunRecord(
        branch,
        result.previous_commit ?? undefined,
        result.workflow_id,
        lane
    )
    const { data: noiseFloor } = useNoiseFloor(
        result.workflow_id,
        result.golden_tag ?? undefined,
        lane
    )
    // Output and figure links are built from the workflow id and file names the results
    // carry; one that is not a plain path segment is not linked at all.
    const linkable = isWorkflowId(result.workflow_id)
    // A smoke-level result is checked, not compared: its card shows what the checks found
    // in place of metrics, and offers no re-bless. A smoke run keeps a large output that
    // does not repeat off the results branch, so such a file is not shown or linked here.
    const smoke = result.level === 'smoke' ? readSmoke(result.smoke) : null
    const held = smoke ? heldBack(smoke) : NO_NAMES
    const pngs = (run?.outputs ?? []).filter(
        (o) =>
            linkable &&
            isPathSegment(o.filename) &&
            o.filename.endsWith('.png') &&
            !o.truncated &&
            !held.has(o.filename)
    )
    // What the run saved besides PNGs: text is shown in place, anything else (a mesh, a
    // video) is listed as a link. A truncated file was not transferred, so it has no link.
    const nonPng = (run?.outputs ?? []).filter(
        (o) => linkable && isPathSegment(o.filename) && !o.filename.endsWith('.png')
    )
    // The file the worker names as the first that differs from the golden leads, so it is
    // never one of those cut.
    const vsGolden = result.vs_golden
    const diffFile = vsGolden?.first_diff?.file
    const texts = nonPng
        .filter((o) => TEXT_OUTPUT.test(o.filename) && !o.truncated && !held.has(o.filename))
        .sort((a, b) => Number(b.filename === diffFile) - Number(a.filename === diffFile))
        .slice(0, MAX_TEXTS)
    // The table of checked files already lists and links every file of a smoke run.
    const files = smoke && smoke.files.length > 0 ? [] : nonPng.filter((o) => !texts.includes(o))
    // The golden's text is fetched only when a text comparison says the run differs from
    // it. The tag is the one the run was compared with, not the one blessed now.
    const goldenTag = result.golden_tag
    const textDiffers =
        vsGolden != null && comparisonKind(vsGolden) === 'text' && !vsGolden.identical && !vsGolden.error
    const diffTag = textDiffers && isPathSegment(goldenTag) ? goldenTag : null

    const timings = run?.timings ?? result.timings
    const exec = timings?.prompt_exec_s
    const prevExec = prevRun?.timings?.prompt_exec_s
    const execDeltaPct =
        exec != null && prevExec != null && prevExec > 0
            ? ((exec - prevExec) / prevExec) * 100
            : null
    const env = run?.env ?? summaryEnv
    const vramPeak = run?.vram_peak_mb ?? result.vram_peak_mb
    const rssPeak = run?.rss_peak_mb ?? result.rss_peak_mb
    const comfyVersion = run?.comfy_version ?? result.comfy_version
    const torchVersion = run?.torch_version ?? result.torch_version ?? env?.torch
    const pythonVersion = run?.python_version ?? result.python_version ?? env?.python
    const runtime = readRuntime(env?.runtime_backends)
    const gpu = readGpu(run?.gpu_name ?? result.gpu_name)
    const memory = [gpu?.allocator, runtime?.aimdo ? 'comfy-aimdo' : null].filter(Boolean).join(' · ')
    const builtFrom = env?.image_sha
    const imageSha = isCommitSha(builtFrom) ? builtFrom : null
    const image = typeof env?.image === 'string' && env.image !== '' ? env.image : null

    // A workflow the run's deadline did not reach was not tested: nothing failed, so its
    // card says so in its own words, not in the red box of a run that stopped.
    const stopped =
        !state.notReached &&
        (result.verdict === 'execution_error' || result.verdict === 'infra_error')
    const validation = run?.validation
    const driftNotes = [
        ...(validation?.missing_nodes ?? []).map((n) => `missing node class: ${n}`),
        ...(validation?.stripped_inputs ?? []).map((n) => `input not in this commit's schema, stripped: ${n}`),
        ...(validation?.filled_defaults ?? []).map((n) => `missing input filled from schema default: ${n}`),
    ]
    // The worker draws figures for image comparisons only; a text result is read from the
    // two texts instead.
    const showGoldenFigures =
        linkable &&
        result.vs_golden &&
        comparisonKind(result.vs_golden) === 'image' &&
        !result.vs_golden.identical &&
        !result.vs_golden.error
    const showPrevFigures =
        linkable &&
        result.vs_previous &&
        comparisonKind(result.vs_previous) === 'image' &&
        !result.vs_previous.identical &&
        !result.vs_previous.error

    return (
        // scroll-mt clears the sticky header when a #wf-<id> link lands on the card.
        <Surface id={workflowAnchor(result.workflow_id)} className="scroll-mt-24 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Wraps and breaks: a long workflow id beside its badge must not widen a phone screen. */}
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                    <h3 className="break-all text-lg font-bold text-charcoal-800 dark:text-white">
                        {result.workflow_id}
                    </h3>
                    <RegressionBadge state={state} />
                </div>
                <div className="text-xs text-ash-500 dark:text-smoke-800">
                    {gpu && (
                        <span title={gpu.raw}>
                            {gpu.name}
                            {/* A smoke card has no golden and no previous run to name after it. */}
                            {(!smoke || result.golden_tag || result.previous_commit) && ' · '}
                        </span>
                    )}
                    {result.golden_tag && <span>golden: {result.golden_tag} · </span>}
                    {result.previous_commit && (
                        <span>
                            prev:{' '}
                            <Link
                                href={commitPageHref(branch, result.previous_commit, lane.id)}
                                className="font-mono hover:text-sapphire-700 dark:hover:text-electric hover:underline"
                            >
                                {result.previous_commit.slice(0, 7)}
                            </Link>
                        </span>
                    )}
                </div>
            </div>

            {/* Three lines: what the run measured, the software it ran on, and the code
                paths ComfyUI chose at startup. */}
            <div className="mt-3 divide-y divide-smoke-300/70 rounded-lg bg-smoke-200/40 px-4 dark:divide-charcoal-400/40 dark:bg-charcoal-700/40">
                <StatRow>
                    {exec != null && (
                        <Stat
                            label="Exec"
                            value={
                                <>
                                    {exec.toFixed(1)}s
                                    {execDeltaPct != null && (
                                        <span className={execDeltaPct > 10 ? 'text-red-400' : muted}>
                                            {' '}
                                            ({execDeltaPct >= 0 ? '+' : ''}
                                            {execDeltaPct.toFixed(1)}% vs prev)
                                        </span>
                                    )}
                                </>
                            }
                        />
                    )}
                    {timings?.server_start_s != null && (
                        <Stat label="Server start" value={`${timings.server_start_s.toFixed(1)}s`} />
                    )}
                    {/* A commit the worker already had checked out takes no time worth a column. */}
                    {timings?.checkout_s != null && timings.checkout_s >= 0.05 && (
                        <Stat label="Checkout" value={`${timings.checkout_s.toFixed(1)}s`} />
                    )}
                    {vramPeak != null && (
                        <Stat
                            label="Peak VRAM"
                            value={
                                <>
                                    {gb(vramPeak)}
                                    {runtime?.vramTotalMb != null && (
                                        <span className={muted}> of {gb(runtime.vramTotalMb)}</span>
                                    )}
                                </>
                            }
                        />
                    )}
                    {rssPeak != null && <Stat label="Peak RSS" value={gb(rssPeak)} />}
                </StatRow>
                <StatRow>
                    {comfyVersion && <Stat label="ComfyUI" value={comfyVersion} />}
                    {torchVersion && <Stat label="Torch" value={torchVersion} />}
                    {pythonVersion && <Stat label="Python" value={pythonVersion.split(' ')[0]} />}
                    {env?.cuda && <Stat label="CUDA" value={env.cuda} />}
                    {env?.driver_version && <Stat label="Driver" value={env.driver_version} />}
                    {(image || imageSha) && (
                        <Stat
                            label="Worker image"
                            title="The worker image, and the commit of the worker repository it was built from"
                            value={
                                <>
                                    {image}
                                    {image && imageSha && <span className={muted}> · </span>}
                                    {imageSha && (
                                        <a
                                            href={`${WORKER_REPO}/commit/${imageSha}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="hover:text-sapphire-700 hover:underline dark:hover:text-electric"
                                        >
                                            {imageSha.slice(0, 7)}
                                        </a>
                                    )}
                                </>
                            }
                        />
                    )}
                </StatRow>
                <StatRow>
                    {runtime && runtime.kernels.length > 0 && (
                        <Stat
                            label="Kernels"
                            title={kernelsTitle(runtime.kernels)}
                            value={<KernelChips kernels={runtime.kernels} />}
                        />
                    )}
                    {runtime?.attention && <Stat label="Attention" value={runtime.attention} />}
                    {runtime?.xformers && <Stat label="xformers" value={runtime.xformers} />}
                    {memory && (
                        <Stat
                            label="Memory"
                            title="The CUDA allocator torch uses, and whether comfy-aimdo started on the GPU"
                            value={memory}
                        />
                    )}
                    {/* Startup lines that name nothing this page knows are shown as they are,
                        so a worker that logs something new is not left blank. */}
                    {runtime && !hasRuntimeFacts(runtime) && (
                        <Stat label="Startup log" value={runtime.lines.join(' · ')} />
                    )}
                </StatRow>
            </div>

            {driftNotes.length > 0 && (
                <div className="mt-3 rounded-lg bg-amber-500/[0.08] px-3 py-2 text-xs text-amber-500">
                    <span className="font-semibold">Schema drift</span> — the workflow was adapted
                    to this commit&apos;s node schema:
                    <ul className="mt-1 list-disc pl-5">
                        {driftNotes.map((n) => (
                            <li key={n} className="font-mono">
                                {n}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {state.notReached && (
                <p className={`mt-3 rounded-lg bg-amber-500/[0.08] px-3 py-2 text-sm ${warnNote}`}>
                    <span className="font-semibold">
                        Not tested: the run&apos;s deadline came before it could start
                    </span>
                    {result.error && <span className="block break-words">{result.error}</span>}
                </p>
            )}

            {stopped && (
                <p className="mt-3 rounded-lg bg-red-500/[0.08] px-3 py-2 text-sm text-red-400">
                    Worker status: <span className="font-mono">{result.worker_status}</span>
                    {result.error && <span> — {result.error}</span>}
                </p>
            )}

            {result.verdict === 'no_baseline' && (
                <p className="mt-3 text-sm text-ash-500 dark:text-smoke-800">
                    No blessed golden baseline for this workflow yet. Generate and bless one via the
                    worker repo&apos;s Golden baselines workflow.
                </p>
            )}

            <div className="mt-4">
                {smoke ? (
                    <SmokeChecks
                        smoke={result.smoke}
                        hrefFor={(name) =>
                            linkable && isPathSegment(name)
                                ? outputUrl(branch, commit, result.workflow_id, name, lane)
                                : null
                        }
                    />
                ) : (
                    <MetricTable
                        vsGolden={result.vs_golden}
                        vsPrevious={result.vs_previous}
                        thresholds={result.thresholds_used}
                        noiseFloor={noiseFloor}
                    />
                )}
            </div>

            {state.verdict === 'fail' && !retired && !smoke && (
                <ReblessCallout workflowId={result.workflow_id} commit={commit} lane={lane} />
            )}

            {pngs.length > 0 && (
                <div className="mt-4">
                    <SectionTitle>Output</SectionTitle>
                    <div className="mt-2 flex flex-wrap gap-3">
                        {pngs.slice(0, 4).map((o) => (
                            <figure key={o.filename} className="w-40">
                                <a
                                    href={outputUrl(branch, commit, result.workflow_id, o.filename, lane)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={o.sha256 ? `sha256 ${o.sha256}` : o.filename}
                                >
                                    <Image
                                        src={outputUrl(branch, commit, result.workflow_id, o.filename, lane)}
                                        alt={o.filename}
                                        width={160}
                                        height={160}
                                        className="h-40 w-40 rounded-lg border border-smoke-300 dark:border-charcoal-400/60 object-cover transition-transform hover:scale-105"
                                    />
                                </a>
                                {o.sha256 && (
                                    <figcaption className="mt-1 truncate font-mono text-[10px] text-ash-500 dark:text-smoke-800">
                                        sha256 {o.sha256.slice(0, 16)}…
                                    </figcaption>
                                )}
                            </figure>
                        ))}
                    </div>
                </div>
            )}

            {texts.length > 0 && (
                <div className="mt-4">
                    <SectionTitle>Generated text</SectionTitle>
                    <div className="mt-2 flex flex-col gap-4">
                        {texts.map((o) => (
                            <TextOutputDiff
                                key={o.filename}
                                filename={o.filename}
                                bytes={o.bytes}
                                sha256={o.sha256}
                                url={outputUrl(branch, commit, result.workflow_id, o.filename, lane)}
                                referenceUrl={
                                    diffTag ? goldenOutputUrl(result.workflow_id, diffTag, o.filename, lane) : null
                                }
                                goldenTag={diffTag}
                                firstDiff={vsGolden?.first_diff}
                            />
                        ))}
                    </div>
                </div>
            )}

            {files.length > 0 && (
                <div className="mt-4">
                    <SectionTitle>Files</SectionTitle>
                    <ul className="mt-2 flex flex-col gap-1 font-mono text-xs">
                        {files.map((o) => (
                            <li key={o.filename} className="break-all text-ash-500 dark:text-smoke-800">
                                {o.truncated ? (
                                    <span className="text-charcoal-800 dark:text-smoke-200">{o.filename}</span>
                                ) : (
                                    <a
                                        href={outputUrl(branch, commit, result.workflow_id, o.filename, lane)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-charcoal-800 dark:text-smoke-200 hover:text-sapphire-700 dark:hover:text-electric hover:underline"
                                    >
                                        {o.filename}
                                    </a>
                                )}
                                {o.bytes != null && <> · {formatBytes(o.bytes)}</>}
                                {o.sha256 && <> · sha256 {o.sha256.slice(0, 16)}…</>}
                                {o.truncated && <> · not transferred, over the worker&apos;s size limit</>}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {(showGoldenFigures || showPrevFigures) && (
                <div className="mt-4">
                    <SectionTitle>Diffs</SectionTitle>
                    <div className="mt-2 flex flex-wrap gap-4">
                        {showGoldenFigures && (
                            <>
                                <Figure
                                    src={figureUrl(branch, commit, result.workflow_id, 'side_by_side_golden.png', lane)}
                                    caption="Golden vs this commit"
                                />
                                <Figure
                                    src={figureUrl(branch, commit, result.workflow_id, 'diff_heatmap_golden.png', lane)}
                                    caption="Abs-diff heatmap vs golden (worst frame)"
                                />
                            </>
                        )}
                        {showPrevFigures && (
                            <>
                                <Figure
                                    src={figureUrl(branch, commit, result.workflow_id, 'side_by_side_prev.png', lane)}
                                    caption="Previous run vs this commit"
                                />
                                <Figure
                                    src={figureUrl(branch, commit, result.workflow_id, 'diff_heatmap_prev.png', lane)}
                                    caption="Abs-diff heatmap vs previous (worst frame)"
                                />
                            </>
                        )}
                    </div>
                </div>
            )}
        </Surface>
    )
}

const NO_MONTHS: string[] = []

const stepClass =
    'inline-flex h-8 items-center gap-1 rounded-lg border border-smoke-300 dark:border-charcoal-400/60 px-2.5 text-xs font-medium'

/**
 * The newer and older runs next to `commit` among a lane's runs (in index order). A commit
 * the lane did not run sits where its commit time `ts` puts it; with no time it has no place.
 */
function neighbours(runs: IndexEntry[], commit: string, ts: number | null) {
    const at = runs.findIndex((e) => e.c === commit)
    if (at !== -1) return { placed: true, newer: runs[at - 1] ?? null, older: runs[at + 1] ?? null }
    if (ts == null) return { placed: false, newer: null, older: null }
    // The first run older than the commit, by the index's order (time, then sha).
    const next = runs.findIndex((e) => entryTime(e) < ts || (entryTime(e) === ts && e.c < commit))
    const olderAt = next === -1 ? runs.length : next
    return { placed: true, newer: runs[olderAt - 1] ?? null, older: runs[olderAt] ?? null }
}

/** One step through the lane's history; a disabled button when there is nothing that way. */
function StepLink({
    entry,
    branch,
    laneId,
    disabledTitle,
    children,
}: React.PropsWithChildren<{
    entry: IndexEntry | null
    branch: string
    laneId: string
    disabledTitle: string
}>) {
    if (!entry) {
        return (
            <span aria-disabled title={disabledTitle} className={`${stepClass} cursor-not-allowed text-ash-500/50`}>
                {children}
            </span>
        )
    }
    return (
        <Link
            href={commitPageHref(branch, entry.c, laneId)}
            title={`${entry.c.slice(0, 7)}${entry.m?.s ? ` · ${entry.m.s}` : ''}`}
            className={`${stepClass} text-charcoal-800 dark:text-smoke-200 hover:border-electric/50 hover:text-sapphire-700 dark:hover:text-electric`}
        >
            {children}
        </Link>
    )
}

/** Breadcrumb back to All Results on this lane and branch, plus newer and older commits on the lane. */
function CommitNav({
    branch,
    commit,
    commitTs,
    laneId,
    runs,
    unknown,
}: {
    branch: string
    commit: string
    commitTs: number | null
    laneId: string
    /** The lane's runs around this commit, in index order. */
    runs: IndexEntry[]
    /** Why the runs around this commit are not known (the index or its older months are loading or failed), else null. */
    unknown: string | null
}) {
    const { placed, newer, older } = neighbours(runs, commit, commitTs)
    const blocked = unknown ?? (placed ? null : "This commit is not in the lane's run index")
    return (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <nav
                aria-label="Breadcrumb"
                className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-ash-500 dark:text-smoke-800"
            >
                <Link href={allResultsHref(laneId, branch)} className="font-medium hover:text-sapphire-700 dark:hover:text-electric hover:underline">
                    All Results
                </Link>
                <span aria-hidden>/</span>
                <span className="break-all font-mono">{branch}</span>
                <span aria-hidden>/</span>
                <span aria-current="page" className="font-mono text-charcoal-800 dark:text-smoke-200">
                    {commit.slice(0, 7)}
                </span>
            </nav>
            <div className="flex items-center gap-2">
                <StepLink
                    entry={blocked ? null : newer}
                    branch={branch}
                    laneId={laneId}
                    disabledTitle={blocked ?? 'The newest tested commit on this lane'}
                >
                    <FiChevronLeft className="h-3.5 w-3.5" aria-hidden />
                    Newer
                </StepLink>
                <StepLink
                    entry={blocked ? null : older}
                    branch={branch}
                    laneId={laneId}
                    disabledTitle={blocked ?? 'The oldest run on this lane'}
                >
                    Older
                    <FiChevronRight className="h-3.5 w-3.5" aria-hidden />
                </StepLink>
            </div>
        </div>
    )
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

/**
 * "11 of 14 workflows have a result" for a summary that a run pushed before it had every
 * result (`partial`), else null. The run's last summary takes its place, so one that is
 * read belongs to a run that did not finish, or that is still going.
 */
function progressText(partial: unknown): string | null {
    if (partial == null || typeof partial !== 'object' || Array.isArray(partial)) return null
    const { done, of } = partial as { done?: unknown; of?: unknown }
    if (!isCount(done) || !isCount(of) || done > of) return 'not every workflow has a result'
    return `${done} of ${of} ${of === 1 ? 'workflow has' : 'workflows have'} a result`
}

/** The workflows that later runs tested again at this commit (`retests`), each once. */
function retestedIds(retests: unknown): string[] {
    const ids = (Array.isArray(retests) ? retests : []).flatMap((run) =>
        run != null && Array.isArray(run.workflows) ? run.workflows : []
    )
    return Array.from(new Set(ids.filter((id): id is string => typeof id === 'string')))
}

const MAX_RETESTED = 10

/**
 * What qualifies the verdict of a summary that is not the lane's whole, finished run of
 * the commit, as lines under the title: a run that did not finish, a run of named
 * workflows only, workflows the run's deadline did not reach, and workflows a later run
 * tested again. Renders nothing for any other summary.
 */
function RunNotes({
    summary,
    workflows,
}: {
    summary: RegressionSummary
    workflows: WorkflowRegressionResult[]
}) {
    const progress = progressText(summary.partial)
    const named = Array.isArray(summary.scope)
    const late = workflows.filter((wf) => wf.worker_status === 'not_reached').length
    const again = retestedIds(summary.retests)
    if (!progress && !named && late === 0 && again.length === 0) return null
    return (
        <ul className="mt-2 flex flex-col gap-0.5 text-sm">
            {progress && (
                <li className={warnNote}>
                    The run that tested this commit did not finish, or is still going: {progress}.
                </li>
            )}
            {named && (
                <li className={warnNote}>
                    Only the workflows named for this run were tested at this commit.
                </li>
            )}
            {late > 0 && (
                <li className={warnNote}>
                    {late === 1 ? '1 workflow was' : `${late} workflows were`} not tested: the
                    run&apos;s deadline came before {late === 1 ? 'it' : 'they'} could start.
                </li>
            )}
            {again.length > 0 && (
                <li className="break-words text-ash-500 dark:text-smoke-800">
                    Tested again by a later run:{' '}
                    <span className="font-mono">{again.slice(0, MAX_RETESTED).join(', ')}</span>
                    {again.length > MAX_RETESTED && ` and ${again.length - MAX_RETESTED} more`}.
                </li>
            )}
        </ul>
    )
}

const notRun = (commit: string): LanePillStatus => ({
    kind: 'missing',
    text: `not run at ${commit.slice(0, 7)}`,
    note: 'not run',
    muted: true,
})

// A run that did not finish has no green verdict yet: what it has so far may all pass.
const notFinished = (commit: string): LanePillStatus => ({
    kind: 'missing',
    text: `the run at ${commit.slice(0, 7)} did not finish, or is still going`,
    note: 'not finished',
})

// `named`: the run tested only the workflows it named, so the verdict is not the lane's.
const verdictStatus = (overall: DisplayState, commit: string, named = false): LanePillStatus => ({
    kind: dotKind(overall),
    text: `${badgeMeta(overall).text} at ${commit.slice(0, 7)}${
        named ? ', named workflows only' : ''
    }`,
})

/**
 * A lane pill's dot on the commit page, from that lane's index head: its verdict for this
 * commit, "not run", or "unknown" for a commit older than a truncated head reaches.
 */
function laneVerdict(
    head: { isPending: boolean; isError: boolean; data: IndexHead | null | undefined } | undefined,
    commit: string,
    commitTs: number | null,
    info: LaneInfo
): LanePillStatus {
    if (!head || head.isPending) return { kind: 'missing', text: "loading this lane's runs" }
    if (head.isError) return { kind: 'missing', text: "this lane's run index could not be loaded" }
    const entry = head.data?.entries.find((e) => e.c === commit)
    if (entry) {
        return verdictStatus(entryOverall(entry, info.goldens), commit, entry.named === true)
    }
    if (headMayOmit(head.data, commitTs)) {
        return {
            kind: 'missing',
            text: `${commit.slice(0, 7)} is older than the runs this lane's index lists: open the lane to see whether it ran`,
            note: 'unknown',
            muted: true,
        }
    }
    return notRun(commit)
}

export default function RegressionCommitPage() {
    const router = useRouter()
    const branch = typeof router.query.branch === 'string' ? router.query.branch : undefined
    const commit = typeof router.query.commit === 'string' ? router.query.commit : undefined
    const laneParam = typeof router.query.lane === 'string' ? router.query.lane : undefined
    // The route params name the files to fetch and go into links and copyable commands,
    // so nothing is fetched for a branch or commit that does not have the expected shape.
    const validBranch = isBranchName(branch)
    const validCommit = isCommitSha(commit)
    const lanesQuery = useLanes()
    const lane = resolveLane(lanesQuery.data, laneParam)
    // Wait for lanes.json so the summary is fetched from the right lane tree the first time;
    // when that fetch fails the failure is reported rather than a lane tree guessed.
    const ready =
        router.isReady && validBranch && validCommit && !lanesQuery.isPending && !lanesQuery.isError
    const summaryQuery = useRegressionSummary(ready ? branch : undefined, commit, lane)
    const summary = summaryQuery.data
    const headQuery = useIndexHead(ready ? branch : undefined, lane.id)
    const head = headQuery.data
    // Every lane's head on this branch (the current lane's shares its cache with headQuery),
    // so the lane switcher can say which lanes ran this commit.
    const laneIds = ready ? orderedLaneIds(lanesQuery.data) : []
    const laneHeads = useIndexHeads(laneIds.map((id) => ({ branch: branch ?? '', lane: id })))
    const listedOn = laneIds.filter((id, i) => laneHeads[i]?.data?.entries.some((e) => e.c === commit))
    // Where the commit sits in time, as the index sorts it: its entry on this lane, else its
    // commit time from the run summary or any lane's entry, else the summary's run time,
    // else another lane's entry. Older summaries carry no commit_meta; the index files their
    // runs by the commit time the worker looked up for them, which can be well before the run.
    const headEntry = head?.entries.find((e) => e.c === commit)
    const otherEntries = laneHeads
        .map((q) => q.data?.entries.find((e) => e.c === commit))
        .filter((e): e is IndexEntry => e != null)
    const commitCt =
        summary?.commit_meta?.committed_ts || otherEntries.find((e) => e.m?.ct)?.m?.ct || null
    const commitTs = headEntry
        ? entryTime(headEntry)
        : commitCt ?? summary?.run_ts ?? (otherEntries[0] ? entryTime(otherEntries[0]) : null)
    // A head lists only the lane's newest runs: for a commit at or past where it stops, load
    // the months around it so Newer, Older and the drift details still find its neighbours.
    // A run this lane published that its head leaves out is filed at or past that point even
    // when its run time is newer; with no commit time to go on, look from that point back.
    const windowStart = headWindowStart(head)
    const filedPastHead = !!summary && !headEntry && commitCt == null
    const olderMonths =
        head && windowStart != null && commitTs != null && (commitTs <= windowStart || filedPastHead)
            ? shardsAround(head, Math.min(commitTs, windowStart))
            : NO_MONTHS
    const shardQueries = useIndexShards(branch ?? '', lane.id, ready ? olderMonths : NO_MONTHS)
    const runs = mergeIndexEntries(head?.entries ?? [], shardQueries.flatMap((q) => q.data?.entries ?? []))
    const entry = runs.find((e) => e.c === commit)
    // The other lanes' pills place the commit by the time this lane's entry files it under once
    // that has loaded; a run time alone does not say where their heads would file it.
    const pillTs = entry ? entryTime(entry) : filedPastHead ? null : commitTs
    const runsUnknown = !headQuery.isSuccess
        ? "The lane's run index is not loaded"
        : shardQueries.some((q) => q.isPending)
        ? "Loading the lane's older runs"
        : shardQueries.some((q) => q.isError)
        ? "The lane's older runs could not be loaded"
        : null

    // A #wf-<id> link lands before the cards exist: scroll to the card once they render,
    // and keep it in view while the cards above load their records and images, until the
    // reader scrolls or a few seconds pass.
    React.useEffect(() => {
        const target = summary ? window.location.hash.slice(1) : ''
        const card = target ? document.getElementById(target) : null
        if (!card) return
        card.scrollIntoView()
        const observer = new ResizeObserver(() => card.scrollIntoView())
        observer.observe(document.body)
        const release = () => observer.disconnect()
        const timer = window.setTimeout(release, 5000)
        const events = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const
        events.forEach((e) => window.addEventListener(e, release, { once: true, passive: true }))
        return () => {
            release()
            window.clearTimeout(timer)
            events.forEach((e) => window.removeEventListener(e, release))
        }
    }, [summary])

    if (router.isReady && (!validBranch || !validCommit)) {
        return (
            <div className="pt-8">
                <Surface className="flex flex-col items-center justify-center gap-2 py-24 text-center">
                    <span className="text-lg font-semibold">
                        {validBranch ? 'Not a valid commit' : 'Not a valid branch'}
                    </span>
                    <span className="text-sm text-ash-500 dark:text-smoke-800">
                        {validBranch
                            ? 'Regression runs are looked up by a full 40-character lowercase commit SHA.'
                            : 'Branch names may use letters, digits, ".", "_", "-" and "/".'}
                    </span>
                    <Link href="/" className="mt-2 text-sm text-sapphire-700 dark:text-electric hover:underline">
                        Back to All Results
                    </Link>
                </Surface>
            </div>
        )
    }

    if (
        !validBranch ||
        !validCommit ||
        !router.isReady ||
        lanesQuery.isPending ||
        (ready && summaryQuery.isPending)
    ) {
        return (
            <div className="flex justify-center items-center py-24">
                <Spinner size="xl" />
            </div>
        )
    }

    // A failed fetch is not "no data": say so and offer a retry.
    if (lanesQuery.isError) {
        return (
            <div className="pt-8">
                <FetchError
                    what="the lane index"
                    error={lanesQuery.error}
                    busy={lanesQuery.isFetching}
                    onRetry={() => lanesQuery.refetch()}
                />
            </div>
        )
    }

    const nav = (
        <CommitNav
            branch={branch}
            commit={commit}
            commitTs={commitTs}
            laneId={lane.id}
            runs={runs}
            unknown={runsUnknown}
        />
    )
    // Every lane, whether or not it ran this commit: one that did not says so but stays
    // clickable. The lane on show takes its dot from the run summary once that has loaded,
    // so it agrees with the page even when its index head is stale or stops short.
    const switcher = (current?: LanePillStatus) =>
        laneIds.length > 1 ? (
            <LanePills
                className="mb-6"
                lanes={lanesQuery.data}
                value={lane.id}
                hrefFor={(id) => commitPageHref(branch, commit, id)}
                statusFor={(id, lanes) =>
                    (id === lane.id ? current : undefined) ??
                    laneVerdict(laneHeads[laneIds.indexOf(id)], commit, pillTs, lanes.lanes[id])
                }
                caption
            />
        ) : null

    if (summaryQuery.isError) {
        return (
            <div className="pt-8">
                {nav}
                {switcher()}
                <FetchError
                    what="the run summary"
                    error={summaryQuery.error}
                    busy={summaryQuery.isFetching}
                    onRetry={() => summaryQuery.refetch()}
                />
            </div>
        )
    }

    if (!summary) {
        // Links without ?lane= (PULSE comments for the primary lane, say) open the primary,
        // which may not have run this commit: point at the lanes that did.
        const ranOn = listedOn.filter((id) => id !== lane.id)
        return (
            <div className="pt-8">
                {nav}
                {switcher(notRun(commit))}
                {lane.missing && (
                    <LaneMissingNotice missing={lane.missing} showing={lane.info?.label ?? lane.id} />
                )}
                <Surface className="flex flex-col items-center justify-center gap-2 py-24 text-center">
                    <span className="text-lg font-semibold">No regression data</span>
                    <span className="text-sm text-ash-500 dark:text-smoke-800">
                        No GPU regression run has been published for{' '}
                        <span className="font-mono">{commit.slice(0, 12)}</span> on{' '}
                        <span className="font-mono">{branch}</span>
                        {lane.info && <> ({lane.info.label})</>}.
                    </span>
                    {ranOn.length > 0 && (
                        <span className="text-sm text-ash-500 dark:text-smoke-800">
                            It ran on{' '}
                            {ranOn.map((id, i) => (
                                <React.Fragment key={id}>
                                    {i > 0 && ', '}
                                    <Link
                                        href={commitPageHref(branch, commit, id)}
                                        className="font-medium text-sapphire-700 dark:text-electric hover:underline"
                                    >
                                        {lanesQuery.data?.lanes[id]?.label ?? id}
                                    </Link>
                                </React.Fragment>
                            ))}
                            .
                        </span>
                    )}
                    <Link href={allResultsHref(lane.id, branch)} className="mt-2 text-sm text-sapphire-700 dark:text-electric hover:underline">
                        Back to All Results
                    </Link>
                </Surface>
            </div>
        )
    }

    const goldens = lane.info?.goldens
    const workflows = Object.values(summary.workflows).sort((a, b) =>
        a.workflow_id.localeCompare(b.workflow_id)
    )
    const states: Record<string, DisplayState> = {}
    for (const wf of workflows) {
        states[wf.workflow_id] = workflowState(
            wf,
            entry?.w[wf.workflow_id],
            goldens?.[wf.workflow_id]?.sha
        )
    }
    // Same rule as the history table's Overall column; older summaries lack has_infra_error.
    const infra =
        summary.has_infra_error ?? workflows.some((wf) => wf.verdict === 'infra_error')
    const overall = overallDisplay(summary.overall, Object.values(states), infra)
    // Green so far is not green: for a run that did not finish, the title and the lane's
    // pill show no verdict, and the notes under the title say how far the run got.
    const greenSoFar = progressText(summary.partial) != null && overall.verdict === 'pass'
    // Nothing on a page of smoke-level results only is compared with a golden.
    const smokeOnly = workflows.length > 0 && workflows.every((wf) => wf.level === 'smoke')
    // The index entry does not carry parents: leave them unknown rather than "none".
    const meta: CommitMeta | null =
        summary.commit_meta ??
        (entry?.m
            ? { subject: entry.m.s, author: entry.m.a, committed_ts: entry.m.ct, parents: null, pr: entry.m.pr }
            : null)
    const retired = isRetiredLane(lane.info)

    return (
        <div className="pt-8">
            {nav}
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="flex flex-wrap items-center gap-3 text-2xl font-extrabold tracking-tight text-charcoal-800 dark:text-white">
                        <span>
                            Commit <span className="font-mono">{commit.slice(0, 7)}</span>
                        </span>
                        {!greenSoFar && <RegressionBadge state={overall} />}
                    </h1>
                    <p className="mt-1 text-sm text-ash-500 dark:text-smoke-800">
                        {smokeOnly ? 'Smoke-level checks' : 'Fixed-seed output comparison'} on{' '}
                        <span className="font-mono">{branch}</span> ·{' '}
                        {new Date(summary.run_ts * 1000).toLocaleString()}
                        {lane.info && <> · {lane.info.label}</>}
                    </p>
                    <RunNotes summary={summary} workflows={workflows} />
                </div>
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                    {meta && <CommitMetaChip meta={meta} />}
                    <a
                        href={`${COMFY_REPO}/commit/${commit}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-smoke-300 dark:border-charcoal-400/60 bg-smoke-200/60 dark:bg-charcoal-700/60 px-3 py-1.5 font-mono text-sm text-charcoal-800 dark:text-smoke-200 hover:border-electric/50"
                    >
                        {commit.slice(0, 12)}
                        <FiExternalLink className="h-3.5 w-3.5" />
                    </a>
                </div>
            </div>
            {switcher(
                greenSoFar
                    ? notFinished(commit)
                    : verdictStatus(overall, commit, Array.isArray(summary.scope))
            )}

            {lane.missing && (
                <LaneMissingNotice missing={lane.missing} showing={lane.info?.label ?? lane.id} />
            )}
            {headQuery.isError && (
                <FetchError
                    what="the run index"
                    error={headQuery.error}
                    busy={headQuery.isFetching}
                    onRetry={() => headQuery.refetch()}
                />
            )}
            <RegressionSummaryHeader
                branch={branch}
                commit={commit}
                lane={lane}
                summary={summary}
                states={states}
                head={head}
                longCadence={isLongCadenceLane(lane.info)}
            />

            <div className="flex flex-col gap-5">
                {workflows.map((wf) => (
                    <WorkflowCard
                        key={wf.workflow_id}
                        branch={branch}
                        commit={commit}
                        lane={lane}
                        result={wf}
                        state={states[wf.workflow_id]}
                        summaryEnv={summary.env}
                        retired={retired}
                    />
                ))}
            </div>
        </div>
    )
}
