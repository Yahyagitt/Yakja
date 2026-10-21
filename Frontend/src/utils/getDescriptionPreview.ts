export function getDescriptionPreview(
    value: string | null | undefined,
    maxLength = 150,
): string {
    const normalized = value?.trim() ?? ''
    if (normalized.length <= maxLength) return normalized
    return `${normalized.slice(0, maxLength).trimEnd()}…`
}
