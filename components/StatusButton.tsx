import { Tooltip } from 'flowbite-react';

interface OSStatusButtonProps {
    text: string;
    status: string;
    /** Tooltip text; defaults to the status's generic label. */
    title?: string;
    onClick?: () => void;
}

const STATUS_STYLES: Record<string, { label: string; classes: string; dot: string }> = {
    red: {
        label: 'Failed',
        classes: 'bg-red-500/15 text-red-400 ring-1 ring-inset ring-red-500/30 hover:bg-red-500/25',
        dot: 'bg-red-500',
    },
    orange: {
        label: 'In Progress',
        classes: 'bg-amber-400/15 text-amber-300 ring-1 ring-inset ring-amber-400/30 hover:bg-amber-400/25',
        dot: 'bg-amber-400 animate-pulse',
    },
    green: {
        label: 'Success',
        classes: 'bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/30 hover:bg-emerald-500/25',
        dot: 'bg-emerald-500',
    },
    // Static amber (no pulse): a state that was acknowledged, e.g. accepted drift.
    amber: {
        label: 'Accepted',
        classes: 'bg-amber-400/15 text-amber-600 dark:text-amber-300 ring-1 ring-inset ring-amber-400/40 hover:bg-amber-400/25',
        dot: 'bg-amber-400',
    },
    // Plum (no pulse): passed, but only on a retry, e.g. a flaky E2E test.
    plum: {
        label: 'Flaky',
        classes: 'bg-plum-400/15 text-plum-600 dark:text-plum-300 ring-1 ring-inset ring-plum-400/40 hover:bg-plum-400/25',
        dot: 'bg-plum-400',
    },
    // Grey that reads on both themes: an outcome that is neither good nor bad, e.g. a skipped test.
    neutral: {
        label: 'Skipped',
        classes: 'bg-smoke-300/70 text-ash-500 ring-1 ring-inset ring-smoke-500/60 hover:bg-smoke-300 dark:bg-charcoal-300/40 dark:text-smoke-700 dark:ring-charcoal-300/50 dark:hover:bg-charcoal-300/60',
        dot: 'bg-ash-500 dark:bg-smoke-700',
    },
    // Outlined, de-emphasised failure: still red-ringed, but nothing changed here.
    muted: {
        label: 'Unchanged',
        classes: 'bg-transparent text-ash-500 dark:text-smoke-700 ring-1 ring-inset ring-red-500/40 hover:bg-red-500/10',
        dot: 'bg-red-500/50',
    },
    default: {
        label: 'Unknown Status',
        classes: 'bg-charcoal-300/40 text-smoke-700 ring-1 ring-inset ring-charcoal-300/50 hover:bg-charcoal-300/60',
        dot: 'bg-smoke-700',
    },
};

/**
 * The same pill as a plain span with a native title: for a badge inside a link, where a
 * button would nest interactive content and a Tooltip per cell would add up.
 */
export const StatusPill: React.FC<{ text: string; status: string; title?: string }> = ({ text, status, title }) => {
    const style = STATUS_STYLES[status] || STATUS_STYLES.default;

    return (
        <span
            title={title ?? style.label}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors ${style.classes}`}
        >
            <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
            {text}
        </span>
    );
};

export const WorkflowStatusButton: React.FC<OSStatusButtonProps> = ({ text, status, title, onClick }) => {
    const style = STATUS_STYLES[status] || STATUS_STYLES.default;

    return (
        <Tooltip content={title ?? style.label} placement="top">
            <button
                type="button"
                onClick={onClick}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${style.classes} ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
            >
                <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                {text}
            </button>
        </Tooltip>
    );
};
