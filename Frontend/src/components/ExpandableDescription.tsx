import { useState } from 'react'
import '../css/ContentExpansion.css'

type ExpandableDescriptionProps = {
    text?: string | null
    className: string
    emptyText?: string
    previewLines?: number
    expandableAfter?: number
}

export default function ExpandableDescription({
    text,
    className,
    emptyText = '',
    previewLines = 4,
    expandableAfter = 220,
}: ExpandableDescriptionProps) {
    const normalizedText = text?.trim() ?? ''
    const displayText = normalizedText || emptyText
    const canExpand = normalizedText.length > expandableAfter
    const [isExpanded, setIsExpanded] = useState(false)

    if (!displayText) return null

    return (
        <div className="yk-expandable-description">
            <p
                className={className}
                style={canExpand && !isExpanded ? {
                    display: '-webkit-box',
                    WebkitBoxOrient: 'vertical',
                    WebkitLineClamp: previewLines,
                    overflow: 'hidden',
                } : undefined}
            >
                {displayText}
            </p>
            {canExpand && (
                <button
                    type="button"
                    className="yk-expandable-description-toggle"
                    aria-expanded={isExpanded}
                    onClick={() => setIsExpanded((current) => !current)}
                >
                    {isExpanded ? 'Show less' : 'More'}
                </button>
            )}
        </div>
    )
}
