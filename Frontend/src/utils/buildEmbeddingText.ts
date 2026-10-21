type EmbeddingContent = {
    title: string,
    description?: string,
    tags: string[]
}

export function buildEmbeddingText({
    title,
    description,
    tags
}: EmbeddingContent): string{
    return [
        title,
        description,
        tags.join(" ")
    ]
        .filter(Boolean)
        .join('\n')
}