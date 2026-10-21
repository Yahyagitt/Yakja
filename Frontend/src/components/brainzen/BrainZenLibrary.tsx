import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import type {
    BrainZenContentItem,
    BrainZenViewMode,
} from './brainzenContentUtils'
import ShareLinkConfirmation from '../ShareLinkConfirmation'
import ExpandableDescription from '../ExpandableDescription'
import { getDescriptionPreview } from '../../utils/getDescriptionPreview'

import {
    formatSavedDate,
    getContentHostname,
    getContentTags,
    getContentTypeLabel,
} from './brainzenContentUtils'

type ShareLinkResult = { shareId: string; url: string }

type BrainZenLibraryProps = {
    content: ReadonlyArray<BrainZenContentItem>
    allContent?: ReadonlyArray<BrainZenContentItem>
    totalContentCount: number
    isLoading: boolean
    isSearching?: boolean
    searchQuery?: string
    searchMode?: 'hybrid' | 'lexical' | 'semantic' | null
    error: string | null
    editError: string | null
    editMessage: string | null
    actionsDisabled: boolean
    hasActiveFilters: boolean
    viewMode: BrainZenViewMode
    onViewModeChange: (mode: BrainZenViewMode) => void
    onClearFilters: () => void
    onSaveContent: () => void
    onRetry: () => void
    onEdit: (item: BrainZenContentItem) => void
    onDelete: (item: BrainZenContentItem) => Promise<void>
    onSetReminder: (item: BrainZenContentItem | null, reminderAt: string, note: string, title: string, idempotencyKey: string) => Promise<void>
    onShare: (item: BrainZenContentItem) => Promise<ShareLinkResult>
    onFindExistingShare: (item: BrainZenContentItem) => Promise<ShareLinkResult | null>
    onDeleteShare: (shareId: string) => Promise<void>
    modalContentId?: string | null
    requestedDetailsContentId?: string | null
    onRequestedDetailsHandled?: () => void
}

type LibraryIconName =
    | 'file'
    | 'pdf'
    | 'news'
    | 'facebook'
    | 'chatgpt'
    | 'gemini'
    | 'perplexity'
    | 'play'
    | 'image'
    | 'instagram'
    | 'headphones'
    | 'x'
    | 'reddit'
    | 'link'
    | 'external'
    | 'edit'
    | 'grid'
    | 'list'
    | 'bookmark'
    | 'calendar'
    | 'more'
    | 'trash'
    | 'bell'
    | 'close'
    | 'share'
    | 'info'

const LIBRARY_ICONS: Record<LibraryIconName, ReactNode> = {
    file: (
        <>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6" />
            <path d="M8 13h8M8 17h8M8 9h2" />
        </>
    ),

    pdf: (
        <>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6" />
            <path d="M7 10h5" />
            <text x="12" y="16.2" textAnchor="middle" fontSize="5.2" fontWeight="700" fill="currentColor" stroke="none">PDF</text>
            <path d="M8 18.5h8" />
        </>
    ),

    news: (
        <>
            <rect x="3" y="4" width="18" height="17" rx="1.5" />
            <path d="M6.5 7.5h5v5h-5z" />
            <path d="M14 8h4M14 11h4M6.5 15h11M6.5 18h11" />
        </>
    ),

    facebook: (
        <>
            <circle cx="12" cy="12" r="9.5" />
            <path d="M13.4 20.8v-7.2h2.5l.4-2.8h-2.9V9c0-.8.3-1.4 1.5-1.4h1.5V5.1c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 4V10.8H8v2.8h2.3v7.2z" fill="currentColor" stroke="none" />
        </>
    ),

    chatgpt: (
        <path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 0 0-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 0 1 .476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.333-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 0 0 5.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0 0 10.205 0a5.947 5.947 0 0 0-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309z" fill="currentColor" fillRule="evenodd" stroke="none" />
    ),

    gemini: (
        <path d="M12 2.8c1.1 5.4 3.8 8.1 9.2 9.2-5.4 1.1-8.1 3.8-9.2 9.2-1.1-5.4-3.8-8.1-9.2-9.2 5.4-1.1 8.1-3.8 9.2-9.2Z" />
    ),

    perplexity: (
        <path d="M22.3977 7.0896h-2.3106V.0676l-7.5094 6.3542V.1577h-1.1554v6.1966L4.4904 0v7.0896H1.6023v10.3976h2.8882V24l6.932-6.3591v6.2005h1.1554v-6.0469l6.9318 6.1807v-6.4879h2.8882V7.0896zm-3.4657-4.531v4.531h-5.355l5.355-4.531zm-13.2862.0676 4.8691 4.4634H5.6458V2.6262zM2.7576 16.332V8.245h7.8476l-6.1149 6.1147v1.9723H2.7576zm2.8882 5.0404v-3.8852h.0001v-2.6488l5.7763-5.7764v7.0111l-5.7764 5.2993zm12.7086.0248-5.7766-5.1509V9.0618l5.7766 5.7766v6.5588zm2.8882-5.0652h-1.733v-1.9723L13.3948 8.245h7.8478v8.087z" fill="currentColor" stroke="none" />
    ),


    play: (
        <>
            <path d="M5 3.5h2.5L20 12 7.5 20.5H5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
        </>
    ),

    image: (
        <>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m21 15-5-5L5 21" />
        </>
    ),

    instagram: (
        <>
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="0.8" />
        </>
    ),

    headphones: (
        <>
            <path d="M3 14v-3a9 9 0 0 1 18 0v3" />
            <rect x="3" y="13" width="4" height="7" rx="2" />
            <rect x="17" y="13" width="4" height="7" rx="2" />
        </>
    ),

    x: (
        <path
            d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3L12 14.4 5.4 22H2.3l7.3-8.4L1.9 2h6.4l4.4 6.5L18.9 2Zm-1.1 18h1.7L7.5 3.9H5.7L17.8 20Z"
            fill="currentColor"
            stroke="none"
        />
    ),

    reddit: (
        <>
            <path d="m14.5 5.2 1-2.7 2.5.7" />
            <circle cx="19.2" cy="4.1" r="1.1" />
            <path d="M4.5 10.1c-1.2-1.1-2.8-.4-2.8 1.1 0 1.2.9 2.1 2.1 2.3M19.5 10.1c1.2-1.1 2.8-.4 2.8 1.1 0 1.2-.9 2.1-2.1 2.3" />
            <path d="M4.7 11.4a7.3 6.6 0 1 0 14.6 0 7.3 6.6 0 1 0-14.6 0Z" />
            <circle cx="9" cy="11" r=".7" fill="currentColor" stroke="none" />
            <circle cx="15" cy="11" r=".7" fill="currentColor" stroke="none" />
            <path d="M9.1 14.2c1.6 1.2 4.2 1.2 5.8 0" />
        </>
    ),

    link: (
        <>
            <path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0" />
            <path d="m14 10.5 1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0" />
            <path d="m8.5 15 7-7" />
        </>
    ),

    external: (
        <>
            <path d="M14 3h7v7" />
            <path d="M10 14 21 3" />
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
        </>
    ),

    edit: (
        <>
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
        </>
    ),

    grid: (
        <>
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </>
    ),

    list: (
        <>
            <path d="M9 6h12M9 12h12M9 18h12" />
            <path d="M3 6h.01M3 12h.01M3 18h.01" />
        </>
    ),

    bookmark: (
        <>
            <path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4z" />
        </>
    ),

    calendar: (
        <>
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M16 3v4M8 3v4M3 10h18" />
        </>
    ),

    more: (
        <>
            <circle cx="5" cy="12" r="1" />
            <circle cx="12" cy="12" r="1" />
            <circle cx="19" cy="12" r="1" />
        </>
    ),

    trash: (
        <>
            <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" />
        </>
    ),

    bell: (
        <>
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
            <path d="M10 21h4" />
        </>
    ),

    close: <path d="M18 6 6 18M6 6l12 12" />,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
}

function LibraryIcon({
    name,
    size = 20,
}: {
    name: LibraryIconName
    size?: number
}) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            {LIBRARY_ICONS[name]}
        </svg>
    )
}

function getResourceIcon(type: string): LibraryIconName {
    switch (type.trim().toLowerCase()) {
        case 'article':
            return 'file'

        case 'pdf':
            return 'pdf'

        case 'news':
            return 'news'

        case 'facebook':
            return 'facebook'

        case 'chatgpt':
            return 'chatgpt'

        case 'gemini':
            return 'gemini'

        case 'perplexity':
            return 'perplexity'

        case 'video':
        case 'youtube':
            return 'play'

        case 'image':
            return 'image'

        case 'instagram':
            return 'instagram'

        case 'audio':
            return 'headphones'

        case 'x':
        case 'tweet':
            return 'x'

        case 'reddit':
            return 'reddit'

        default:
            return 'link'
    }
}

function getResourceBadge(type: string): string {
    const normalized = type.trim().toLowerCase()

    // YouTube content belongs to the Video display category.
    if (normalized === 'youtube') {
        return 'VIDEO'
    }

    return getContentTypeLabel(normalized).toUpperCase()
}

function getDateTimeAttribute(
    value: string | Date | null | undefined,
): string | undefined {
    if (!value) {
        return undefined
    }

    const date = value instanceof Date ? value : new Date(value)

    return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function formatDetailsSavedDate(value: string | Date | null | undefined): string {
    const formatted = formatSavedDate(value)
    if (formatted.startsWith('Saved on ')) return formatted.slice('Saved on '.length)
    if (formatted.startsWith('Saved ')) return formatted.slice('Saved '.length)
    return formatted
}

function ResourceTags({
    item,
    limit = 3,
}: {
    item: BrainZenContentItem
    limit?: number
}) {
    const tags = getContentTags(item)
    const [isExpanded, setIsExpanded] = useState(false)
    const visibleTags = isExpanded ? tags : tags.slice(0, limit)
    const remainingCount = tags.length - visibleTags.length

    if (tags.length === 0) {
        return null
    }

    return (
        <div
            className={`bz-content-tags${isExpanded ? ' is-expanded' : ''}`}
            aria-label="Content tags"
        >
            {visibleTags.map((tag) => (
                <span className="bz-content-tag" key={tag.toLowerCase()}>
                    #{tag}
                </span>
            ))}

            {remainingCount > 0 && (
                <button
                    className="bz-content-tag bz-content-tag-more"
                    type="button"
                    aria-label={`Show ${remainingCount} additional tags`}
                    title={`Show ${remainingCount} additional tags`}
                    onClick={(event) => {
                        event.stopPropagation()
                        setIsExpanded(true)
                    }}
                >
                    +{remainingCount}
                </button>
            )}
        </div>
    )
}

function DetailTags({ item }: { item: BrainZenContentItem }) {
    const tags = getContentTags(item)
    const [isExpanded, setIsExpanded] = useState(false)
    const visibleTags = isExpanded ? tags : tags.slice(0, 3)
    const remainingCount = tags.length - visibleTags.length

    if (tags.length === 0) return null

    return (
        <div className="yk-details-tags" aria-label="Content tags">
            {visibleTags.map((tag) => (
                <span key={tag.toLocaleLowerCase()}>#{tag}</span>
            ))}
            {remainingCount > 0 && (
                <button
                    className="yk-details-tag-more"
                    type="button"
                    aria-label={`Show ${remainingCount} additional tags`}
                    title={`Show ${remainingCount} additional tags`}
                    onClick={() => setIsExpanded(true)}
                >
                    +{remainingCount}
                </button>
            )}
        </div>
    )
}

function ResourceActions({
    item,
    actionsDisabled,
    onEdit,
    onRequestDelete,
    onRequestReminder,
    onShare,
    onOpenDetails,
}: {
    item: BrainZenContentItem
    actionsDisabled: boolean
    onEdit: (item: BrainZenContentItem) => void
    onRequestDelete: (item: BrainZenContentItem) => void
    onRequestReminder: (item: BrainZenContentItem) => void
    onShare: (item: BrainZenContentItem) => void
    onOpenDetails: (item: BrainZenContentItem) => void
}) {
    const [menuOpen, setMenuOpen] = useState(false)

    return (
        <div className="bz-content-actions">
            <a
                className="bz-content-icon-button"
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${item.title || 'resource'} in a new tab`}
                title="Open resource"
                onClick={(event) => event.stopPropagation()}
            >
                <LibraryIcon name="external" size={19} />
            </a>

            <div className="bz-content-menu-wrap">
                <button
                    className="bz-content-icon-button"
                    type="button"
                    aria-label={`More actions for ${item.title || 'resource'}`}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    title="More actions"
                    disabled={actionsDisabled}
                    onClick={(event) => {
                        event.stopPropagation()
                        setMenuOpen((open) => !open)
                    }}
                >
                    <LibraryIcon name="more" size={19} />
                </button>

                {menuOpen && (
                    <>
                        <button
                            type="button"
                            className="bz-content-menu-dismiss"
                            aria-label="Close actions menu"
                            tabIndex={-1}
                            onClick={() => setMenuOpen(false)}
                        />
                        <div className="bz-content-menu" role="menu" aria-label={`Actions for ${item.title || 'resource'}`}>
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    setMenuOpen(false)
                                    onOpenDetails(item)
                                }}
                            >
                                <LibraryIcon name="info" size={17} />
                                <span>View details</span>
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    setMenuOpen(false)
                                    onShare(item)
                                }}
                                disabled={actionsDisabled}
                            >
                                <LibraryIcon name="share" size={17} />
                                <span>Share / Copy link</span>
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    setMenuOpen(false)
                                    onEdit(item)
                                }}
                                disabled={actionsDisabled}
                            >
                                <LibraryIcon name="edit" size={17} />
                                <span>Update</span>
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    setMenuOpen(false)
                                    onRequestReminder(item)
                                }}
                                disabled={actionsDisabled}
                            >
                                <LibraryIcon name="bell" size={17} />
                                <span>Set Reminder</span>
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                className="is-destructive"
                                onClick={() => {
                                    setMenuOpen(false)
                                    onRequestDelete(item)
                                }}
                                disabled={actionsDisabled}
                            >
                                <LibraryIcon name="trash" size={17} />
                                <span>Delete</span>
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}

function GridCard({
    item,
    isModalTarget,
    actionsDisabled,
    onEdit,
    onRequestDelete,
    onRequestReminder,
    onShare,
    onOpenDetails,
}: {
    item: BrainZenContentItem
    isModalTarget: boolean
    actionsDisabled: boolean
    onEdit: (item: BrainZenContentItem) => void
    onRequestDelete: (item: BrainZenContentItem) => void
    onRequestReminder: (item: BrainZenContentItem) => void
    onShare: (item: BrainZenContentItem) => void
    onOpenDetails: (item: BrainZenContentItem) => void
}) {
    const description = item.description?.trim()

    return (
        <article
            className={`bz-content-card${isModalTarget ? ' is-modal-target' : ''}`}
            onClick={(event) => {
                const target = event.target
                if (!(target instanceof Element)) return
                if (target.closest('.bz-content-actions, a, button, [role="menu"]')) return
                if (target.closest('.bz-content-card-main')) return
                onOpenDetails(item)
            }}
        >
            <div className="bz-content-card-top">
                <div className="bz-content-kind">
                    <LibraryIcon name={getResourceIcon(item.type)} size={23} />
                    <div className="bz-content-source">
                        <span className="bz-content-type">{getResourceBadge(item.type)}</span>
                        <span className="bz-content-separator" aria-hidden="true">·</span>
                        <span className="bz-content-domain" title={item.link}>{getContentHostname(item.link)}</span>
                    </div>
                </div>
                <ResourceActions
                    item={item}
                    actionsDisabled={actionsDisabled}
                    onEdit={onEdit}
                    onRequestDelete={onRequestDelete}
                    onRequestReminder={onRequestReminder}
                    onShare={onShare}
                    onOpenDetails={onOpenDetails}
                />
            </div>

            <div
                className="bz-content-card-main"
                role="button"
                tabIndex={0}
                aria-label={`View details for ${item.title || 'resource'}`}
                onClick={(event) => {
                    const target = event.target
                    if (target instanceof Element && target.closest('.bz-content-tag-overflow')) return
                    onOpenDetails(item)
                }}
                onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onOpenDetails(item)
                    }
                }}
            >
                <h3 className="bz-content-card-title">{item.title.trim() || 'Untitled resource'}</h3>
                {description && <p className="bz-content-card-description">{description}</p>}
                <div className="bz-content-card-tags">
                    <ResourceTags item={item} />
                </div>
            </div>

            <div className="bz-content-card-footer">
                <LibraryIcon name="calendar" size={15} />
                <time dateTime={getDateTimeAttribute(item.createdAt)}>{formatSavedDate(item.createdAt)}</time>
            </div>
        </article>
    )
}

function ListRow({
    item,
    isModalTarget,
    actionsDisabled,
    onEdit,
    onRequestDelete,
    onRequestReminder,
    onShare,
    onOpenDetails,
}: {
    item: BrainZenContentItem
    isModalTarget: boolean
    actionsDisabled: boolean
    onEdit: (item: BrainZenContentItem) => void
    onRequestDelete: (item: BrainZenContentItem) => void
    onRequestReminder: (item: BrainZenContentItem) => void
    onShare: (item: BrainZenContentItem) => void
    onOpenDetails: (item: BrainZenContentItem) => void
}) {
    const description = item.description?.trim()

    return (
        <article
            className={`bz-content-row${isModalTarget ? ' is-modal-target' : ''}`}
            onClick={(event) => {
                const target = event.target
                if (!(target instanceof Element)) return
                if (target.closest('.bz-content-actions, a, button, [role="menu"], .bz-content-tag-overflow')) return
                if (target.closest('.bz-content-row-main-clickable')) return
                onOpenDetails(item)
            }}
        >
            <div className="bz-content-row-icon"><LibraryIcon name={getResourceIcon(item.type)} size={24} /></div>
            <div
                className="bz-content-row-main bz-content-row-main-clickable"
                role="button"
                tabIndex={0}
                aria-label={`View details for ${item.title || 'resource'}`}
                onClick={() => onOpenDetails(item)}
                onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onOpenDetails(item)
                    }
                }}
            >
                <div className="bz-content-row-source">
                    <span className="bz-content-type">{getResourceBadge(item.type)}</span>
                    <span className="bz-content-separator" aria-hidden="true">·</span>
                    <span className="bz-content-domain" title={item.link}>{getContentHostname(item.link)}</span>
                </div>
                <h3 className="bz-content-row-title">{item.title.trim() || 'Untitled resource'}</h3>
                {description && <p className="bz-content-row-description">{description}</p>}
            </div>
            <div className="bz-content-row-tags"><ResourceTags item={item} limit={3} /></div>
            <div className="bz-content-row-date">
                <LibraryIcon name="calendar" size={15} />
                <time dateTime={getDateTimeAttribute(item.createdAt)}>{formatSavedDate(item.createdAt)}</time>
            </div>
            <ResourceActions
                item={item}
                actionsDisabled={actionsDisabled}
                onEdit={onEdit}
                onRequestDelete={onRequestDelete}
                onRequestReminder={onRequestReminder}
                onShare={onShare}
                onOpenDetails={onOpenDetails}
            />
        </article>
    )
}

function LibraryEmptyState({
    filtered,
    searchQuery,
    onClearFilters,
    onSaveContent,
}: {
    filtered: boolean
    searchQuery?: string
    onClearFilters: () => void
    onSaveContent: () => void
}) {
    return (
        <div className="bz-library-empty-state">
            <div className="bz-empty-art" aria-hidden="true">
                <div className="bz-empty-orbit">
                    <LibraryIcon name="bookmark" size={43} />
                </div>
                <span className="bz-empty-star bz-empty-star-one">✦</span>
                <span className="bz-empty-star bz-empty-star-two">✦</span>
                <span className="bz-empty-star bz-empty-star-three">·</span>
            </div>

            <h3>
                {searchQuery?.trim()
                    ? 'No matching resources found'
                    : filtered
                        ? 'No resources match these filters'
                        : 'Your personal brain space starts here'}
            </h3>

            <p>
                {searchQuery?.trim()
                    ? 'Try a different phrase or clear your search to see your full library.'
                    : filtered
                        ? 'Try another content type or tag, or clear your filters to see your library.'
                        : 'Save an article, video, note, or link you want to return to. Yakja will keep it organized in one place.'}
            </p>

            <button
                className="bz-library-primary"
                type="button"
                onClick={filtered ? onClearFilters : onSaveContent}
            >
                <span aria-hidden="true">+</span>
                {searchQuery?.trim() ? 'Clear search' : filtered ? 'Clear filters' : 'Save Your First Content'}
            </button>
        </div>
    )
}

export default function BrainZenLibrary({
    content,
    totalContentCount,
    isLoading,
    isSearching = false,
    searchQuery = '',
    searchMode = null,
    error,
    editError,
    editMessage,
    actionsDisabled,
    hasActiveFilters,
    viewMode,
    onViewModeChange,
    onClearFilters,
    onSaveContent,
    onRetry,
    onEdit,
    onDelete,
    onSetReminder,
    onShare,
    onFindExistingShare,
    onDeleteShare,
    modalContentId = null,
    requestedDetailsContentId = null,
    onRequestedDetailsHandled,
    allContent = content,
}: BrainZenLibraryProps) {
    const countLabel = searchQuery.trim()
        ? `${content.length.toLocaleString()} results`
        : hasActiveFilters
            ? `${content.length} of ${totalContentCount}`
            : totalContentCount.toLocaleString()

    const singularOrPlural = content.length === 1 ? 'item' : 'items'
    const [reminderTarget, setReminderTarget] = useState<BrainZenContentItem | null>(null)
    const [reminderContentId, setReminderContentId] = useState<string | null>(null)
    const [reminderTitle, setReminderTitle] = useState('')
    const [reminderDate, setReminderDate] = useState('')
    const [reminderTime, setReminderTime] = useState('')
    const [reminderMinDate, setReminderMinDate] = useState('')
    const [reminderMinTime, setReminderMinTime] = useState('')
    const [reminderNote, setReminderNote] = useState('')
    const [reminderError, setReminderError] = useState<string | null>(null)
    const [isSavingReminder, setIsSavingReminder] = useState(false)
    // One key per form intent; reuse it only when retrying the exact same payload.
    const reminderCreateRequestRef = useRef<{ fingerprint: string; key: string } | null>(null)
    const reminderSubmitInProgressRef = useRef(false)
    const [detailsTarget, setDetailsTarget] = useState<BrainZenContentItem | null>(null)
    const [requestedDetailsError, setRequestedDetailsError] = useState<string | null>(null)
    const handledRequestedDetailsIdRef = useRef<string | null>(null)

    useEffect(() => {
        if (!requestedDetailsContentId) {
            handledRequestedDetailsIdRef.current = null
            return
        }

        // Wait until the library request completes so a temporary empty loading
        // state is not mistaken for a deleted linked resource.
        if (isLoading || handledRequestedDetailsIdRef.current === requestedDetailsContentId) {
            return
        }

        const requestedItem = allContent.find((item) => item._id === requestedDetailsContentId)
        const requestedId = requestedDetailsContentId

        // Defer the resulting UI state updates until after the effect has finished.
        // Keep the request pending until this callback runs so Strict Mode's
        // setup/cleanup cycle cannot mark the request handled before it opens.
        const timeoutId = window.setTimeout(() => {
            if (handledRequestedDetailsIdRef.current === requestedId) {
                return
            }

            handledRequestedDetailsIdRef.current = requestedId

            if (requestedItem) {
                setRequestedDetailsError(null)
                setDetailsTarget(requestedItem)
            } else {
                setRequestedDetailsError(
                    'We could not find the content linked to this reminder in your loaded BrainZen library. It may have been deleted; refresh the library and try again.',
                )
            }

            onRequestedDetailsHandled?.()
        }, 0)

        return () => window.clearTimeout(timeoutId)
    }, [requestedDetailsContentId, isLoading, allContent, onRequestedDetailsHandled])

    const [shareConfirmationTarget, setShareConfirmationTarget] = useState<BrainZenContentItem | null>(null)
    const [shareTarget, setShareTarget] = useState<BrainZenContentItem | null>(null)
    const [shareLink, setShareLink] = useState<ShareLinkResult | null>(null)
    const [shareError, setShareError] = useState<string | null>(null)
    const [isLoadingShare, setIsLoadingShare] = useState(false)
    const [isCopyingShare, setIsCopyingShare] = useState(false)
    const [isDeletingShare, setIsDeletingShare] = useState(false)
    const [isShareDeleteConfirmOpen, setIsShareDeleteConfirmOpen] = useState(false)
    const [shareCopied, setShareCopied] = useState(false)

    const [deleteTarget, setDeleteTarget] = useState<BrainZenContentItem | null>(null)
    const [deleteError, setDeleteError] = useState<string | null>(null)
    const [isDeletingContent, setIsDeletingContent] = useState(false)
    const activeModalContentId = modalContentId ?? detailsTarget?._id ?? shareConfirmationTarget?._id ?? shareTarget?._id ?? deleteTarget?._id ?? reminderTarget?._id ?? null

    function toLocalDateTimeInput(date: Date): string {
        const offset = date.getTimezoneOffset()
        return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16)
    }

    function openReminderForm(item: BrainZenContentItem) {
        reminderCreateRequestRef.current = null
        const defaultDateTime = new Date(Date.now() + 2 * 60 * 60 * 1000)
        defaultDateTime.setMinutes(0, 0, 0)
        const minDateTime = toLocalDateTimeInput(new Date())
        setReminderTarget(item)
        setReminderContentId(item._id)
        setReminderTitle((item.title.trim() || 'Saved resource').slice(0, 120))
        setReminderMinDate(minDateTime.slice(0, 10))
        setReminderMinTime(minDateTime.slice(11, 16))
        setReminderDate(toLocalDateTimeInput(defaultDateTime).slice(0, 10))
        setReminderTime(toLocalDateTimeInput(defaultDateTime).slice(11, 16))
        setReminderNote('')
        setReminderError(null)
    }

    function closeReminderForm() {
        if (isSavingReminder || reminderSubmitInProgressRef.current) return
        reminderCreateRequestRef.current = null
        setReminderTarget(null)
        setReminderError(null)
    }

    async function handleReminderSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!reminderTarget || isSavingReminder || reminderSubmitInProgressRef.current) return

        const parsedDate = new Date(`${reminderDate}T${reminderTime}`)
        if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
            setReminderError('Choose a date and time in the future.')
            return
        }

        reminderSubmitInProgressRef.current = true
        setIsSavingReminder(true)
        setReminderError(null)
        try {
            const linkedItem = reminderContentId
                ? allContent.find((item) => item._id === reminderContentId) ?? null
                : null
            const normalizedTitle = reminderTitle.trim() || (
                linkedItem
                    ? `Review: ${linkedItem.title.trim() || 'Saved resource'}`
                    : 'Yakja reminder'
            )
            const normalizedNote = reminderNote.trim()
            const fingerprint = JSON.stringify({
                title: normalizedTitle,
                ...(normalizedNote ? { note: normalizedNote } : {}),
                reminderAt: parsedDate.toISOString(),
                ...(linkedItem ? { contentId: linkedItem._id } : {}),
            })
            if (
                !reminderCreateRequestRef.current ||
                reminderCreateRequestRef.current.fingerprint !== fingerprint
            ) {
                const key = typeof crypto !== 'undefined' && 'randomUUID' in crypto
                    ? crypto.randomUUID()
                    : `yakja-${Date.now()}-${Math.random().toString(36).slice(2)}-${linkedItem?._id ?? 'standalone'}`
                reminderCreateRequestRef.current = { fingerprint, key }
            }

            await onSetReminder(
                linkedItem,
                parsedDate.toISOString(),
                normalizedNote,
                normalizedTitle,
                reminderCreateRequestRef.current.key,
            )
            reminderCreateRequestRef.current = null
            setReminderTarget(null)
        } catch (caughtError: unknown) {
            setReminderError(caughtError instanceof Error ? caughtError.message : 'Could not create the reminder.')
        } finally {
            setIsSavingReminder(false)
            reminderSubmitInProgressRef.current = false
        }
    }

    async function openShareDialog(item: BrainZenContentItem) {
        // A click must never create a persistent share by itself. First look for an
        // existing link (a read-only request); only ask for confirmation if none exists.
        setShareError(null)
        setShareCopied(false)
        setShareLink(null)
        try {
            const existingLink = await onFindExistingShare(item)
            if (existingLink) {
                setShareTarget(item)
                setShareLink(existingLink)
                setShareConfirmationTarget(null)
                return
            }
        } catch (caughtError: unknown) {
            // The create endpoint is idempotent, so the user may still confirm and
            // the server will return an existing link or create one safely.
            setShareError(caughtError instanceof Error ? caughtError.message : 'Could not check for an existing share link.')
        }
        setShareConfirmationTarget(item)
    }

    async function handleConfirmCreateShare() {
        if (!shareConfirmationTarget || isLoadingShare) return
        const item = shareConfirmationTarget
        setIsLoadingShare(true)
        setShareError(null)
        setShareCopied(false)
        try {
            const link = await onShare(item)
            setShareTarget(item)
            setShareLink(link)
            setShareConfirmationTarget(null)
        } catch (caughtError: unknown) {
            setShareError(caughtError instanceof Error ? caughtError.message : 'Could not create a share link.')
        } finally {
            setIsLoadingShare(false)
        }
    }

    async function handleCopyShareLink() {
        if (!shareLink || isCopyingShare) return
        setIsCopyingShare(true)
        setShareError(null)
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is not available in this browser. Select the link and copy it manually.')
            await navigator.clipboard.writeText(shareLink.url)
            setShareCopied(true)
        } catch (caughtError: unknown) {
            setShareError(caughtError instanceof Error ? caughtError.message : 'Could not copy the share link. Select the link and copy it manually.')
        } finally {
            setIsCopyingShare(false)
        }
    }

    async function handleDeleteShareLink() {
        if (!shareLink || isDeletingShare) return
        setIsDeletingShare(true)
        setShareError(null)
        try {
            await onDeleteShare(shareLink.shareId)
            setIsShareDeleteConfirmOpen(false)
            setShareTarget(null)
            setShareLink(null)
        } catch (caughtError: unknown) {
            setShareError(caughtError instanceof Error ? caughtError.message : 'Could not delete the share link.')
        } finally {
            setIsDeletingShare(false)
        }
    }

    async function handleConfirmDelete() {
        if (!deleteTarget || isDeletingContent) return
        setIsDeletingContent(true)
        setDeleteError(null)
        try {
            await onDelete(deleteTarget)
            setDetailsTarget(null)
            setDeleteTarget(null)
        } catch (caughtError: unknown) {
            setDeleteError(caughtError instanceof Error ? caughtError.message : 'Could not delete this resource.')
        } finally {
            setIsDeletingContent(false)
        }
    }

    return (
        <section className="bz-library" aria-labelledby="bz-library-heading">
            {requestedDetailsError && (
                <div className="bz-library-state bz-library-state-error" role="alert">
                    <h3>Linked content unavailable</h3>
                    <p>{requestedDetailsError}</p>
                    <button
                        type="button"
                        className="bz-library-secondary"
                        onClick={() => setRequestedDetailsError(null)}
                    >
                        Dismiss
                    </button>
                </div>
            )}
            <header className="bz-library-header">
                <div className="bz-library-heading-group">
                    <h2 id="bz-library-heading">{searchQuery.trim() ? 'Search results' : 'All Content'}</h2>

                    <span className="bz-library-count">
                        {countLabel}{searchQuery.trim() ? '' : ` ${singularOrPlural}`}
                    </span>
                </div>

                <div
                    className="bz-view-toggle"
                    role="group"
                    aria-label="Content layout"
                >
                    <button
                        type="button"
                        className={viewMode === 'grid' ? 'is-active' : ''}
                        aria-pressed={viewMode === 'grid'}
                        onClick={() => onViewModeChange('grid')}
                    >
                        <LibraryIcon name="grid" size={17} />
                        <span>Grid</span>
                    </button>

                    <button
                        type="button"
                        className={viewMode === 'list' ? 'is-active' : ''}
                        aria-pressed={viewMode === 'list'}
                        onClick={() => onViewModeChange('list')}
                    >
                        <LibraryIcon name="list" size={18} />
                        <span>List</span>
                    </button>
                </div>
            </header>

            {editError && (
                <p className="bz-library-feedback bz-library-feedback-error" role="alert">
                    {editError}
                </p>
            )}

            {editMessage && (
                <p className="bz-library-feedback bz-library-feedback-success" role="status">
                    {editMessage}
                </p>
            )}

            {searchQuery.trim() && (isSearching || searchMode) && (
                <p className="bz-library-search-status" role="status" aria-live="polite">
                    {isSearching
                        ? 'Searching your library…'
                        : searchMode === 'hybrid'
                            ? 'Hybrid search · keyword + meaning'
                            : searchMode === 'semantic'
                                ? 'Semantic search · meaning'
                                : 'Keyword search · partial retrieval'}
                </p>
            )}

            {error && totalContentCount > 0 && !searchQuery.trim() && (
                <div className="bz-library-load-error" role="alert">
                    <span>
                        We couldn't refresh your library. The previously loaded content is still shown.
                    </span>

                    <button type="button" onClick={onRetry}>
                        Retry
                    </button>
                </div>
            )}

            {isLoading && totalContentCount === 0 ? (
                <div className="bz-library-state" role="status">
                    <span className="bz-library-spinner" aria-hidden="true" />
                    <p>Loading your library…</p>
                </div>
            ) : error && searchQuery.trim() ? (
                <div className="bz-library-state bz-library-state-error">
                    <h3>Search failed</h3>
                    <p>{error}</p>
                    <button className="bz-library-secondary" type="button" onClick={onRetry}>
                        Try search again
                    </button>
                </div>
            ) : error && totalContentCount === 0 ? (
                <div className="bz-library-state bz-library-state-error">
                    <h3>We couldn't load your library</h3>
                    <p>{error}</p>
                    <button className="bz-library-secondary" type="button" onClick={onRetry}>
                        Try again
                    </button>
                </div>
            ) : isSearching ? (
                <div className="bz-library-state" role="status" aria-live="polite">
                    <span className="bz-library-spinner" aria-hidden="true" />
                    <p>Searching your library…</p>
                </div>
            ) : content.length === 0 && totalContentCount > 0 ? (
                <LibraryEmptyState
                    filtered={hasActiveFilters}
                    searchQuery={searchQuery}
                    onClearFilters={onClearFilters}
                    onSaveContent={onSaveContent}
                />
            ) : totalContentCount === 0 ? (
                <LibraryEmptyState
                    filtered={hasActiveFilters}
                    searchQuery={searchQuery}
                    onClearFilters={onClearFilters}
                    onSaveContent={onSaveContent}
                />
            ) : viewMode === 'grid' ? (
                <div className="bz-content-grid">
                    {content.map((item) => (
                        <GridCard
                            key={item._id}
                            item={item}
                            isModalTarget={activeModalContentId === item._id}
                            actionsDisabled={actionsDisabled}
                            onEdit={onEdit}
                            onRequestDelete={(item) => { setDeleteTarget(item); setDeleteError(null) }}
                            onRequestReminder={openReminderForm}
                            onShare={(item) => { void openShareDialog(item) }}
                            onOpenDetails={setDetailsTarget}
                        />
                    ))}
                </div>
            ) : (
                <div className="bz-content-list">
                    {content.map((item) => (
                        <ListRow
                            key={item._id}
                            item={item}
                            isModalTarget={activeModalContentId === item._id}
                            actionsDisabled={actionsDisabled}
                            onEdit={onEdit}
                            onRequestDelete={(item) => { setDeleteTarget(item); setDeleteError(null) }}
                            onRequestReminder={openReminderForm}
                            onShare={(item) => { void openShareDialog(item) }}
                            onOpenDetails={setDetailsTarget}
                        />
                    ))}
                </div>
            )}

            {detailsTarget && (
                <div className="bz-reminder-modal-backdrop yk-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetailsTarget(null) }}>
                    <section className="yk-content-details-modal" role="dialog" aria-modal="true" aria-labelledby="yk-content-details-title">
                        <header className="yk-details-top">
                            <div className="yk-details-resource-heading">
                                <span className="yk-details-type-icon"><LibraryIcon name={getResourceIcon(detailsTarget.type)} size={30} /></span>
                                <div className="yk-details-title-block">
                                    <p className="yk-details-meta"><span>{getResourceBadge(detailsTarget.type)}</span><span aria-hidden="true">·</span><span>{getContentHostname(detailsTarget.link)}</span></p>
                                    <h2 id="yk-content-details-title">{detailsTarget.title.trim() || 'Untitled resource'}</h2>
                                    {detailsTarget.description?.trim() && <p className="yk-details-summary">{getDescriptionPreview(detailsTarget.description, 150)}</p>}
                                    <DetailTags item={detailsTarget} />
                                </div>
                            </div>
                            <div className="yk-details-heading-actions">
                                <a href={detailsTarget.link} target="_blank" rel="noopener noreferrer" className="yk-details-open-link"><LibraryIcon name="external" size={17} />Open Link</a>
                                <button type="button" className="yk-modal-close" aria-label="Close content details" onClick={() => setDetailsTarget(null)}>×</button>
                            </div>
                        </header>

                        <div className="yk-modal-divider" />
                        <section className="yk-details-facts" aria-label="Content details">
                            <div className="yk-details-fact">
                                <LibraryIcon name="link" size={22} />
                                <span>Original URL</span>
                                <a href={detailsTarget.link} target="_blank" rel="noopener noreferrer" title={detailsTarget.link}>{detailsTarget.link}<LibraryIcon name="external" size={16} /></a>
                            </div>
                            <div className="yk-details-fact">
                                <LibraryIcon name={getResourceIcon(detailsTarget.type)} size={22} />
                                <span>Type</span>
                                <strong>{getContentTypeLabel(detailsTarget.type)}</strong>
                            </div>
                            <div className="yk-details-fact">
                                <LibraryIcon name="calendar" size={22} />
                                <span>Date saved</span>
                                <strong>{formatDetailsSavedDate(detailsTarget.createdAt)}</strong>
                            </div>
                        </section>

                        <div className="yk-modal-divider" />
                        <section className="yk-details-description">
                            <LibraryIcon name="file" size={24} />
                            <div>
                                <h3>Description</h3>
                                <ExpandableDescription
                                    key={detailsTarget._id}
                                    text={detailsTarget.description}
                                    className="yk-details-description-text"
                                    emptyText="No description has been added to this resource yet."
                                    previewLines={4}
                                    expandableAfter={220}
                                />
                            </div>
                        </section>

                        <footer className="yk-details-actions">
                            <a href={detailsTarget.link} target="_blank" rel="noopener noreferrer" className="yk-detail-action yk-detail-action-secondary"><LibraryIcon name="external" size={17} />Open Link</a>
                            <button type="button" className="yk-detail-action yk-detail-action-primary" onClick={() => { const item = detailsTarget; setDetailsTarget(null); onEdit(item) }}><LibraryIcon name="edit" size={17} />Edit</button>
                            <button type="button" className="yk-detail-action yk-detail-action-secondary" onClick={() => { const item = detailsTarget; void openShareDialog(item) }}><LibraryIcon name="share" size={17} />Share</button>
                            <button type="button" className="yk-detail-action yk-detail-action-danger" onClick={() => { const item = detailsTarget; setDetailsTarget(null); setDeleteTarget(item); setDeleteError(null) }}><LibraryIcon name="trash" size={17} />Delete</button>
                        </footer>
                    </section>
                </div>
            )}

            {shareConfirmationTarget && (
                <ShareLinkConfirmation
                    kind="content"
                    resourceTitle={shareConfirmationTarget.title}
                    isSubmitting={isLoadingShare}
                    error={shareError}
                    onCancel={() => { setShareConfirmationTarget(null); setShareError(null) }}
                    onConfirm={() => void handleConfirmCreateShare()}
                />
            )}

            {shareTarget && (
                <div className="bz-reminder-modal-backdrop yk-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isDeletingShare) { setShareTarget(null); setShareError(null) } }}>
                    <section className="yk-share-modal" role="dialog" aria-modal="true" aria-labelledby="yk-share-title">
                        <header className="yk-share-heading">
                            <span className="yk-share-heading-icon"><LibraryIcon name="link" size={36} /></span>
                            <div className="yk-share-heading-copy">
                                <p className="yk-modal-kicker">SHARE CONTENT</p>
                                <h2 id="yk-share-title">Share this content</h2>
                            </div>
                            <button type="button" className="yk-modal-close" aria-label="Close share dialog" disabled={isDeletingShare} onClick={() => { setShareTarget(null); setShareError(null) }}>×</button>
                        </header>
                        <p className="yk-share-explanation">Anyone with this link can view this content after signing in to Yakja. The link stays active until you delete it.</p>
                        <div className="yk-share-link-row">
                            <LibraryIcon name="link" size={20} />
                            <input type="text" aria-label="Share URL" readOnly value={shareLink?.url ?? ''} placeholder={isLoadingShare ? 'Creating your share link…' : 'Share link unavailable'} onFocus={(event) => event.currentTarget.select()} />
                            <button type="button" className="yk-share-copy-button" disabled={!shareLink || isLoadingShare || isCopyingShare || isDeletingShare} onClick={() => void handleCopyShareLink()}>
                                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></svg>
                                {isCopyingShare ? 'Copying…' : shareCopied ? 'Copied!' : 'Copy'}
                            </button>
                        </div>
                        {isLoadingShare && <p className="yk-share-status" role="status">Preparing your share link…</p>}
                        {shareError && <p className="yk-modal-error" role="alert">{shareError}</p>}
                        <div className="yk-share-divider" />
                        <button type="button" className="yk-share-delete-button" disabled={!shareLink || isLoadingShare || isDeletingShare} onClick={() => { setShareError(null); setIsShareDeleteConfirmOpen(true) }}>
                            <LibraryIcon name="trash" size={19} />
                            {isDeletingShare ? 'Deleting link…' : 'Delete Link'}
                        </button>
                        <p className="yk-share-delete-note">This will permanently delete the link. The content will remain in your BrainZen.</p>
                    </section>
                </div>
            )}

            {isShareDeleteConfirmOpen && shareLink && (
                <div className="yk-share-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isDeletingShare) setIsShareDeleteConfirmOpen(false) }}>
                    <section className="yk-share-confirm" role="alertdialog" aria-modal="true" aria-labelledby="yk-content-share-delete-title">
                        <button type="button" className="yk-modal-close yk-confirm-close" aria-label="Close share deletion confirmation" disabled={isDeletingShare} onClick={() => { setIsShareDeleteConfirmOpen(false); setShareError(null) }}>×</button>
                        <span className="yk-share-confirm-icon"><LibraryIcon name="trash" size={25} /></span>
                        <h2 id="yk-content-share-delete-title">Are you sure?</h2>
                        <p>You want to permanently delete this?</p>
                        {shareError && <p className="yk-share-feedback is-error" role="alert">{shareError}</p>}
                        <div className="yk-share-confirm-actions">
                            <button type="button" disabled={isDeletingShare} onClick={() => { setIsShareDeleteConfirmOpen(false); setShareError(null) }}>No</button>
                            <button type="button" disabled={isDeletingShare} onClick={() => void handleDeleteShareLink()}>{isDeletingShare ? 'Deleting…' : 'Yes'}</button>
                        </div>
                    </section>
                </div>
            )}

            {deleteTarget && (
                <div className="bz-reminder-modal-backdrop yk-modal-backdrop yk-delete-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isDeletingContent) { setDeleteTarget(null); setDeleteError(null) } }}>
                    <section className="yk-delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="yk-delete-title" aria-describedby="yk-delete-description">
                        <button type="button" className="yk-modal-close yk-confirm-close" aria-label="Close delete confirmation" disabled={isDeletingContent} onClick={() => { setDeleteTarget(null); setDeleteError(null) }}>×</button>
                        <span className="yk-delete-icon"><LibraryIcon name="trash" size={30} /></span>
                        <h2 id="yk-delete-title">Are you sure?</h2>
                        <p id="yk-delete-description">You want to permanently delete this?</p>
                        {deleteError && <p className="yk-modal-error" role="alert">{deleteError}</p>}
                        <div className="yk-delete-actions">
                            <button type="button" className="yk-secondary-action" disabled={isDeletingContent} onClick={() => { setDeleteTarget(null); setDeleteError(null) }}>No</button>
                            <button type="button" className="yk-primary-action" disabled={isDeletingContent} onClick={() => void handleConfirmDelete()}>{isDeletingContent ? 'Deleting…' : 'Yes'}</button>
                        </div>
                    </section>
                </div>
            )}

            {reminderTarget && (
                <div className="bz-reminder-modal-backdrop yk-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeReminderForm() }}>
                    <section className="yk-reminder-modal" role="dialog" aria-modal="true" aria-labelledby="yk-reminder-title">
                        <header className="yk-reminder-heading">
                            <div>
                                <p className="yk-modal-kicker yk-reminder-kicker">BRAINZEN <span>·</span> REMINDER</p>
                                <h2 id="yk-reminder-title">Set a reminder</h2>
                                <p>Choose when to return to this resource.</p>
                            </div>
                            <button type="button" className="yk-modal-close" aria-label="Close reminder form" disabled={isSavingReminder} onClick={closeReminderForm}>×</button>
                        </header>
                        <form className="yk-reminder-form" onSubmit={(event) => void handleReminderSubmit(event)}>
                            <div className="yk-reminder-field">
                                <label htmlFor="yk-reminder-title-input">Reminder title <span>*</span></label>
                                <p>Give this reminder a clear name.</p>
                                <div className="yk-reminder-title-input-wrap">
                                    <input id="yk-reminder-title-input" type="text" maxLength={120} required value={reminderTitle} onChange={(event) => setReminderTitle(event.target.value)} />
                                    <span>{reminderTitle.length}/120</span>
                                </div>
                            </div>
                            <div className="yk-reminder-field">
                                <label>Date and time <span>*</span></label>
                                <p>Choose a future date and time.</p>
                                <div className="yk-reminder-date-time">
                                    <label className="yk-reminder-date-input" htmlFor="yk-reminder-date"><LibraryIcon name="calendar" size={19} /><input id="yk-reminder-date" type="date" value={reminderDate} min={reminderMinDate} required onChange={(event) => { setReminderDate(event.target.value); if (event.target.value !== reminderMinDate) setReminderMinTime('00:00') }} /></label>
                                    <label className="yk-reminder-time-input" htmlFor="yk-reminder-time"><span aria-hidden="true">◷</span><input id="yk-reminder-time" type="time" value={reminderTime} min={reminderDate === reminderMinDate ? reminderMinTime : undefined} required onChange={(event) => setReminderTime(event.target.value)} /></label>
                                </div>
                            </div>
                            <div className="yk-reminder-field">
                                <label htmlFor="yk-reminder-note">Note <span className="yk-optional">· Optional</span></label>
                                <p>Add a detail you’ll want to remember later.</p>
                                <textarea id="yk-reminder-note" rows={3} value={reminderNote} maxLength={1000} placeholder="What do you want to revisit?" onChange={(event) => setReminderNote(event.target.value)} />
                            </div>
                            <div className="yk-reminder-field">
                                <label htmlFor="yk-reminder-related">Related content <span className="yk-optional">· Optional</span></label>
                                <p>Leave this empty for a standalone reminder.</p>
                                <div className="yk-reminder-related-select">
                                    <LibraryIcon name="file" size={20} />
                                    <select id="yk-reminder-related" value={reminderContentId ?? ''} onChange={(event) => setReminderContentId(event.target.value || null)}>
                                        <option value="">No related content</option>
                                        {allContent.map((item) => <option value={item._id} key={item._id}>{item.title.trim() || 'Untitled resource'}</option>)}
                                    </select>
                                    {reminderContentId && <button type="button" aria-label="Remove related content" disabled={isSavingReminder} onClick={() => setReminderContentId(null)}>×</button>}
                                    <span className="yk-related-chevron" aria-hidden="true">⌄</span>
                                </div>
                            </div>
                            {reminderError && <p className="yk-modal-error" role="alert">{reminderError}</p>}
                            <div className="yk-reminder-form-actions">
                                <button type="submit" className="yk-primary-action" disabled={isSavingReminder}><LibraryIcon name="bell" size={18} />{isSavingReminder ? 'Setting reminder…' : 'Set Reminder'}</button>
                                <button type="button" className="yk-secondary-action" disabled={isSavingReminder} onClick={closeReminderForm}>Cancel</button>
                            </div>
                            <p className="yk-reminder-footnote"><LibraryIcon name="bell" size={16} />Browser alerts require permission. Email delivery is handled by Yakja.</p>
                        </form>
                    </section>
                </div>
            )}
        </section>
    )
}
