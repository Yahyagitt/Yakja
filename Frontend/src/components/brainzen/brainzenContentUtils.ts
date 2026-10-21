export type BrainZenTag =
    | string
    | {
        title?: string | null
    }

export type BrainZenContentItem = {
    _id: string
    link: string
    type: string
    title: string
    description?: string | null
    tags?: ReadonlyArray<BrainZenTag> | null
    tagTitles?: ReadonlyArray<string> | null
    createdAt?: string | Date | null
    updatedAt?: string | Date | null
}

export type BrainZenSortOrder = 'newest' | 'oldest'

export type BrainZenViewMode = 'grid' | 'list'

export const BRAINZEN_CONTENT_TYPE_OPTIONS = [
    { value: 'article', label: 'Article' },
    { value: 'video', label: 'Video' },
    { value: 'image', label: 'Image' },
    { value: 'audio', label: 'Audio' },
    { value: 'pdf', label: 'PDF' },
    { value: 'youtube', label: 'YouTube' },
    { value: 'instagram', label: 'Instagram' },
    { value: 'reddit', label: 'Reddit' },
    { value: 'facebook', label: 'Facebook' },
    { value: 'tweet', label: 'Tweet' },
    { value: 'x', label: 'X' },
    { value: 'chatgpt', label: 'ChatGPT' },
    { value: 'gemini', label: 'Gemini' },
    { value: 'perplexity', label: 'Perplexity' },
    { value: 'news', label: 'News' },
    { value: 'other', label: 'Other' },
] as const

const TYPE_LABELS: Record<string, string> = Object.fromEntries(
    BRAINZEN_CONTENT_TYPE_OPTIONS.map(({ value, label }) => [
        value,
        label,
    ]),
)

export function getContentTypeLabel(type: string): string {
    const normalizedType = type.trim().toLowerCase()

    return (
        TYPE_LABELS[normalizedType] ??
        (normalizedType
            ? normalizedType.charAt(0).toUpperCase() + normalizedType.slice(1)
            : 'Other')
    )
}

/**
 * In the API response, tags may be available as tagTitles or as
 * populated tag objects. Prefer tagTitles, falling back to populated tags.
 */
export function getContentTags(
    item: Pick<BrainZenContentItem, 'tags' | 'tagTitles'>,
): string[] {
    const savedTagTitles = Array.isArray(item.tagTitles)
        ? item.tagTitles.filter(
            (tag): tag is string =>
                typeof tag === 'string' && tag.trim().length > 0,
        )
        : []

    const populatedTags = Array.isArray(item.tags)
        ? item.tags.flatMap((tag): string[] => {
            if (typeof tag === 'string' && tag.trim()) {
                return [tag.trim()]
            }

            if (
                typeof tag === 'object' &&
                tag !== null &&
                typeof tag.title === 'string' &&
                tag.title.trim()
            ) {
                return [tag.title.trim()]
            }

            return []
        })
        : []

    const candidates =
        savedTagTitles.length > 0 ? savedTagTitles : populatedTags

    const uniqueTags = new Map<string, string>()

    for (const candidate of candidates) {
        const trimmedTag = candidate.trim()
        const normalizedTag = trimmedTag.toLocaleLowerCase()

        if (normalizedTag && !uniqueTags.has(normalizedTag)) {
            uniqueTags.set(normalizedTag, trimmedTag)
        }
    }

    return [...uniqueTags.values()]
}

export function getContentHostname(link: string): string {
    try {
        const normalizedLink = link.trim()
        const url = new URL(
            /^[a-z][a-z\d+.-]*:/i.test(normalizedLink)
                ? normalizedLink
                : `https://${normalizedLink}`,
        )

        return url.hostname.replace(/^www\./i, '') || 'Saved resource'
    } catch {
        return 'Saved resource'
    }
}

function getTimestamp(value: string | Date | null | undefined): number | null {
    if (!value) {
        return null
    }

    const timestamp =
        value instanceof Date ? value.getTime() : Date.parse(value)

    return Number.isFinite(timestamp) ? timestamp : null
}

/**
 * Newest/oldest sorting uses creation time, with _id as a
 * deterministic tie-breaker. Missing timestamps remain at the end.
 */
export function compareContentByDate(
    left: BrainZenContentItem,
    right: BrainZenContentItem,
    order: BrainZenSortOrder,
): number {
    const leftTime = getTimestamp(left.createdAt)
    const rightTime = getTimestamp(right.createdAt)

    if (leftTime === null && rightTime !== null) {
        return 1
    }

    if (leftTime !== null && rightTime === null) {
        return -1
    }

    if (leftTime !== null && rightTime !== null && leftTime !== rightTime) {
        return order === 'newest'
            ? rightTime - leftTime
            : leftTime - rightTime
    }

    return order === 'newest'
        ? right._id.localeCompare(left._id)
        : left._id.localeCompare(right._id)
}

export function formatSavedDate(
    value: string | Date | null | undefined,
): string {
    const timestamp = getTimestamp(value)

    if (timestamp === null) {
        return 'Saved date unavailable'
    }

    const differenceInSeconds = (timestamp - Date.now()) / 1000

    // Avoid confusing relative labels for timestamps in the future.
    if (differenceInSeconds > 60) {
        return `Saved on ${new Date(timestamp).toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        })}`
    }

    if (Math.abs(differenceInSeconds) < 60) {
        return 'Saved just now'
    }

    const units: {
        seconds: number
        unit: Intl.RelativeTimeFormatUnit
    }[] = [
            { seconds: 60 * 60 * 24 * 365, unit: 'year' },
            { seconds: 60 * 60 * 24 * 30, unit: 'month' },
            { seconds: 60 * 60 * 24 * 7, unit: 'week' },
            { seconds: 60 * 60 * 24, unit: 'day' },
            { seconds: 60 * 60, unit: 'hour' },
            { seconds: 60, unit: 'minute' },
        ]

    const elapsedSeconds = Math.abs(differenceInSeconds)
    const selectedUnit = units.find(
        ({ seconds }) => elapsedSeconds >= seconds,
    )

    if (!selectedUnit) {
        return 'Saved just now'
    }

    const amount = Math.max(
        1,
        Math.round(elapsedSeconds / selectedUnit.seconds),
    )

    const relativeFormatter = new Intl.RelativeTimeFormat(undefined, {
        numeric: 'auto',
    })

    return `Saved ${relativeFormatter.format(-amount, selectedUnit.unit)}`
}