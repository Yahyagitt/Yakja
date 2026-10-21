import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '@clerk/react'

import BrainZenIcon from './brainzen/BrainZenIcon'
import ExpandableDescription from './ExpandableDescription'
import { getDescriptionPreview } from '../utils/getDescriptionPreview'
import { getSharedData, ShareApiError } from '../api/share.api'
import type { SharedResource } from '../api/share.api'
import { getContentHostname, getContentTags, getContentTypeLabel } from './brainzen/brainzenContentUtils'
import '../css/SharedLinksPage.css'

const EMPTY_SHARED_RESOURCES: SharedResource[] = []

type SearchSharedLinksPageProps = {
    hidden?: boolean
    onSaveResource: (resource: SharedResource) => void
    revokedShareIds?: string[]
    savedResourceResult?: { link: string; type: string; title: string; sequence: number } | null
    isSaveModalOpen?: boolean
}

function extractShareId(value: string): string | null {
    const candidate = value.trim()
    if (/^[a-f0-9]{32}$/i.test(candidate)) return candidate.toLowerCase()

    const directPathMatch = candidate.match(/(?:^|\/)share\/([a-f0-9]{32})(?:[/?#]|$)/i)
    if (directPathMatch) return directPathMatch[1].toLowerCase()

    try {
        const url = new URL(candidate)
        const match = url.pathname.match(/^\/share\/([a-f0-9]{32})\/?$/i)
        return match?.[1]?.toLowerCase() ?? null
    } catch {
        return null
    }
}

function looksLikeShareUrl(value: string): boolean {
    const candidate = value.trim()
    // A normal source URL is valid search text; only malformed Yakja share paths
    // should produce a share-link validation error.
    return /(?:^|\/)share\//i.test(candidate) || /^\/share(?:\/|$)/i.test(candidate)
}

function getResourceKey(resource: SharedResource): string {
    return `${resource.link.trim().toLocaleLowerCase()}::${resource.type.trim().toLocaleLowerCase()}`
}

function getResourceTags(resource: SharedResource): string[] {
    return getContentTags(resource)
}

function SharedResourceTags({ tags }: { tags: string[] }) {
    const [isExpanded, setIsExpanded] = useState(false)
    const visibleTags = isExpanded ? tags : tags.slice(0, 4)
    const remainingCount = tags.length - visibleTags.length

    return (
        <div className="yk-search-shared-card-tags" aria-label="Shared resource tags">
            {visibleTags.map((tag) => <span key={tag.toLocaleLowerCase()}>#{tag}</span>)}
            {remainingCount > 0 && (
                <button
                    type="button"
                    className="yk-search-shared-card-tags-more"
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

function getShareLoadError(caughtError: unknown): string {
    const message = caughtError instanceof Error ? caughtError.message : 'Could not load that shared link.'
    const apiError = caughtError instanceof ShareApiError ? caughtError : null

    if (apiError?.code === 'SHARED_RESOURCE_UNAVAILABLE' || /content no longer exists|original shared resource is no longer available|resource no longer exists/i.test(message)) {
        return 'The original resource is no longer available, so this shared item cannot be opened.'
    }
    if (apiError?.code === 'SHARE_NOT_ACTIVE' || apiError?.status === 404 || /^(invalid share link|share link not found)$/i.test(message.trim())) {
        return 'This share link is no longer active. It may have been deleted or revoked.'
    }
    if (apiError?.status === 401 || apiError?.status === 403 || /session could not be verified|sign in again|unauthorized/i.test(message)) {
        return 'Your Yakja session is no longer authorized to view this shared content. Sign in again to continue.'
    }
    return message
}

export default function SearchSharedLinksPage({ hidden = false, onSaveResource, revokedShareIds = [], savedResourceResult = null, isSaveModalOpen = false }: SearchSharedLinksPageProps) {
    const { getToken } = useAuth()
    // One field has two modes: ordinary text filters resources already loaded;
    // a pasted Yakja share URL or ID is loaded when the user presses Enter.
    const [searchInput, setSearchInput] = useState('')
    const [resources, setResources] = useState<SharedResource[]>([])
    const [loadedShareId, setLoadedShareId] = useState<string | null>(null)
    const [isLoading, setIsLoading] = useState(false)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [savedKeys, setSavedKeys] = useState<Set<string>>(() => new Set())
    const [selectedSaveKey, setSelectedSaveKey] = useState<string | null>(null)
    const [detailsTarget, setDetailsTarget] = useState<SharedResource | null>(null)
    const loadRequestId = useRef(0)
    const pendingShareId = extractShareId(searchInput)
    const isLoadedShareRevoked = Boolean(loadedShareId && revokedShareIds.includes(loadedShareId))
    // A revoked share is hidden immediately from render instead of resetting local state
    // inside an effect. This also prevents stale resources flashing during the next render.
    const displayedResources = isLoadedShareRevoked ? EMPTY_SHARED_RESOURCES : resources
    const displayedLoadError = isLoadedShareRevoked
        ? 'This share link is no longer active. It was deleted or revoked by its owner.'
        : loadError
    // Never keep showing cached shared content inside the dialog after its source
    // link is revoked or the active collection no longer contains that resource.
    const activeDetailsTarget = detailsTarget && !isLoadedShareRevoked
        && displayedResources.some((resource) => getResourceKey(resource) === getResourceKey(detailsTarget))
        ? detailsTarget
        : null

    useEffect(() => {
        if (!detailsTarget) return

        function handleDetailsKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') setDetailsTarget(null)
        }

        document.addEventListener('keydown', handleDetailsKeyDown)
        return () => document.removeEventListener('keydown', handleDetailsKeyDown)
    }, [detailsTarget])

    const visibleResources = useMemo(() => {
        // Derive revoked visibility inside the memo so its dependencies are stable.
        // Keep the collection visible while a share URL is being pasted into the field.
        const currentResources = isLoadedShareRevoked ? EMPTY_SHARED_RESOURCES : resources
        const query = extractShareId(searchInput) ? '' : searchInput.trim().toLocaleLowerCase()
        if (!query) return currentResources

        return currentResources.filter((resource) => {
            const searchableText = [
                resource.title,
                resource.description ?? '',
                resource.type,
                resource.link,
                getContentHostname(resource.link),
                ...getResourceTags(resource),
            ].join(' ').toLocaleLowerCase()
            return searchableText.includes(query)
        })
    }, [resources, isLoadedShareRevoked, searchInput])

    async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const shareId = extractShareId(searchInput)

        // An ordinary phrase only filters the current collection. A malformed share URL
        // is different: clear the former collection so it cannot be mistaken for this link.
        if (!shareId) {
            if (looksLikeShareUrl(searchInput)) {
                loadRequestId.current += 1
                setResources([])
                setLoadedShareId(null)
                setSavedKeys(new Set())
                setDetailsTarget(null)
                setLoadError('This is not a valid Yakja share URL. Check that it contains /share/ followed by a 32-character share ID.')
                setNotice(null)
            }
            return
        }

        const requestId = ++loadRequestId.current
        // Each submitted share replaces the last collection instead of merging into it.
        setResources([])
        setLoadedShareId(null)
        setSavedKeys(new Set())
        setDetailsTarget(null)
        setIsLoading(true)
        setLoadError(null)
        setNotice(null)

        try {
            const token = await getToken()
            if (!token) throw new Error('Your session could not be verified. Please sign in again.')

            const response = await getSharedData(shareId, token)
            if (requestId !== loadRequestId.current) return
            const incoming = response.content ? [response.content] : (response.contents ?? [])
            const deduplicated = new Map<string, SharedResource>()
            for (const resource of incoming) {
                if (!resource || typeof resource.link !== 'string' || typeof resource.type !== 'string') continue
                deduplicated.set(getResourceKey(resource), resource)
            }
            const nextResources = [...deduplicated.values()]
            setResources(nextResources)
            setLoadedShareId(shareId)
            setSearchInput('')
            setNotice(nextResources.length === 1 ? 'Shared resource loaded.' : `${nextResources.length} shared resources loaded.`)
        } catch (caughtError) {
            if (requestId !== loadRequestId.current) return
            setResources([])
            setLoadedShareId(null)
            setLoadError(getShareLoadError(caughtError))
        } finally {
            if (requestId === loadRequestId.current) setIsLoading(false)
        }
    }

    // A viewer may already have this page open when its owner revokes the share in
    // another tab/account. Revalidate when returning to the tab; do not trust cached data.
    // Shares revoked in this workspace are already hidden by the derived display state above.
    useEffect(() => {
        if (!loadedShareId || hidden || revokedShareIds.includes(loadedShareId)) return
        let checking = false
        let cancelled = false
        const revalidate = async () => {
            if (checking || document.visibilityState === 'hidden') return
            checking = true
            const shareId = loadedShareId
            try {
                const token = await getToken()
                if (!token) throw new Error('Your session could not be verified. Please sign in again.')
                const response = await getSharedData(shareId, token)
                const incoming = response.content ? [response.content] : (response.contents ?? [])
                if (cancelled || shareId !== loadedShareId) return
                const deduplicated = new Map<string, SharedResource>()
                for (const resource of incoming) {
                    if (resource && typeof resource.link === 'string' && typeof resource.type === 'string') {
                        deduplicated.set(getResourceKey(resource), resource)
                    }
                }
                setResources([...deduplicated.values()])
            } catch (caughtError) {
                if (cancelled || shareId !== loadedShareId) return
                const message = getShareLoadError(caughtError)
                if (/no longer active|resource is no longer available|session is no longer authorized/i.test(message)) {
                    setResources([])
                    setLoadedShareId(null)
                    setSavedKeys(new Set())
                    setLoadError(message)
                    setNotice(null)
                }
            } finally {
                checking = false
            }
        }
        window.addEventListener('focus', revalidate)
        document.addEventListener('visibilitychange', revalidate)
        // Verify immediately when the section becomes visible again, then keep it fresh.
        void revalidate()
        const intervalId = window.setInterval(() => { void revalidate() }, 30_000)
        return () => {
            cancelled = true
            window.clearInterval(intervalId)
            window.removeEventListener('focus', revalidate)
            document.removeEventListener('visibilitychange', revalidate)
        }
    }, [loadedShareId, getToken, hidden, revokedShareIds])

    useEffect(() => {
        if (!savedResourceResult) return

        // This result arrives from the parent after the user confirms the Save a Resource
        // form and the API call succeeds. Defer the state update so it does not synchronously
        // cascade from the effect that observes the cross-component save result.
        const timeoutId = window.setTimeout(() => {
            const key = getResourceKey(savedResourceResult)
            setSavedKeys((current) => new Set(current).add(key))
            setNotice(`Saved “${savedResourceResult.title || 'Shared resource'}” to your BrainZen library.`)
            setLoadError(null)
        }, 0)

        return () => window.clearTimeout(timeoutId)
    }, [savedResourceResult])

    function handleSave(resource: SharedResource) {
        // The owner of this page opens the editable Save a Resource modal. Saving and
        // embedding are completed by App.tsx only after the user confirms the form.
        setSelectedSaveKey(getResourceKey(resource))
        setNotice(null)
        onSaveResource(resource)
    }

    return (
        <section className="yk-search-shared-page" hidden={hidden} aria-label="Search shared links">
            <header className="yk-search-shared-hero">
                <div className="yk-search-shared-hero-copy">
                    <p className="yk-share-eyebrow"><span /> SEARCH SHARED LINKS</p>
                    <h1>Shared <em>Brain</em></h1>
                    <p>A collection of resources shared with you.</p>
                </div>
            </header>

            <div className="yk-search-shared-main">
                <div className="yk-search-shared-toolbar">
                    <form className="yk-search-shared-search" onSubmit={handleSearchSubmit} role="search" aria-label="Search or load shared resources">
                        <BrainZenIcon name="search" size={22} />
                        <input
                            type="text"
                            aria-label="Search shared content or paste a share URL"
                            placeholder="Search shared content..."
                            value={searchInput}
                            onChange={(event) => {
                                if (isLoadedShareRevoked) {
                                    setLoadedShareId(null)
                                    setResources([])
                                    setSavedKeys(new Set())
                                    setDetailsTarget(null)
                                }
                                setSearchInput(event.target.value)
                                setLoadError(null)
                                setNotice(null)
                            }}
                            autoComplete="off"
                            disabled={isLoading}
                        />
                        {pendingShareId ? (
                            <button type="submit" className="yk-search-shared-load-button" disabled={isLoading}>
                                {isLoading ? 'Loading…' : 'Load link'}
                            </button>
                        ) : searchInput ? (
                            <button type="button" className="yk-search-shared-clear" aria-label="Clear search" onClick={() => {
                                if (isLoadedShareRevoked) {
                                    setLoadedShareId(null)
                                    setResources([])
                                    setSavedKeys(new Set())
                                    setDetailsTarget(null)
                                }
                                setSearchInput('')
                                setLoadError(null)
                                setNotice(null)
                            }}>
                                ×
                            </button>
                        ) : null}
                    </form>
                    <p className="yk-search-shared-field-help">
                        Search resources already loaded here, or paste a Yakja share URL/ID and press Enter to add its content.
                    </p>
                </div>

                {displayedLoadError && <p className="yk-search-shared-status is-error" role="alert">{displayedLoadError}</p>}
                {notice && <p className="yk-search-shared-status is-success" role="status">{notice}</p>}

                {displayedResources.length === 0 ? (
                    <div className="yk-search-shared-empty">
                        <BrainZenIcon name="link" size={35} />
                        <h2>Start with a shared link</h2>
                        <p>Paste a Yakja share URL or ID into the search field above. You can then search within the loaded resources and save copies to your own BrainZen library.</p>
                    </div>
                ) : (
                    <>
                        <div className="yk-search-shared-summary">
                            <span>{visibleResources.length} shared {visibleResources.length === 1 ? 'item' : 'items'}{searchInput.trim() && !pendingShareId ? ' found' : ''}</span>
                            <div className="yk-search-shared-hint"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7h.01" /></svg><span className="yk-search-shared-hint-copy">Click</span><span className="yk-search-shared-plus-badge" aria-hidden="true">+</span><span className="yk-search-shared-hint-copy">to save a copy to your BrainZen.</span></div>
                        </div>

                        {visibleResources.length === 0 ? (
                            <div className="yk-search-shared-empty"><h2>No matching resources</h2><p>Try another title, type, source, description, or tag.</p></div>
                        ) : (
                            <div className="yk-search-shared-grid">
                                {visibleResources.map((resource) => {
                                    const key = getResourceKey(resource)
                                    const tags = getResourceTags(resource)
                                    const isSaved = savedKeys.has(key)
                                    return (
                                        <article className={`yk-search-shared-card${isSaveModalOpen && selectedSaveKey === key ? ' is-modal-target' : ''}${activeDetailsTarget && getResourceKey(activeDetailsTarget) === key ? ' is-details-target' : ''}`} key={key}>
                                            <div
                                                className="yk-search-shared-card-main"
                                                role="button"
                                                tabIndex={0}
                                                aria-haspopup="dialog"
                                                aria-label={`View details for ${resource.title || 'shared resource'}`}
                                                onClick={() => setDetailsTarget(resource)}
                                                onKeyDown={(event) => {
                                                    if (event.target !== event.currentTarget) return
                                                    if (event.key !== 'Enter' && event.key !== ' ') return
                                                    event.preventDefault()
                                                    setDetailsTarget(resource)
                                                }}
                                            >
                                                <div className="yk-search-shared-card-header">
                                                    <ContentTypeIcon type={resource.type} />
                                                    <div className="yk-search-shared-card-copy">
                                                        <div className="yk-search-shared-meta"><strong>{getContentTypeLabel(resource.type)}</strong><span>·</span><span>{getContentHostname(resource.link)}</span></div>
                                                        <h2>{resource.title || 'Untitled resource'}</h2>
                                                        {resource.description && <p>{getDescriptionPreview(resource.description, 220)}</p>}
                                                    </div>
                                                </div>
                                            </div>
                                            {tags.length > 0 && <SharedResourceTags tags={tags} />}
                                            <div className="yk-search-shared-card-footer">
                                                <button
                                                    type="button"
                                                    className="yk-search-shared-save"
                                                    aria-label={isSaved ? `${resource.title} saved to BrainZen` : `Save a copy of ${resource.title} to BrainZen`}
                                                    title={isSaved ? 'Saved to BrainZen' : 'Review and save a copy to BrainZen'}
                                                    disabled={isSaved}
                                                    onClick={() => handleSave(resource)}
                                                >
                                                    {isSaved ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg> : <BrainZenIcon name="plus" size={25} />}
                                                </button>
                                            </div>
                                        </article>
                                    )
                                })}
                            </div>
                        )}
                    </>
                )}
            </div>

            {activeDetailsTarget && (
                <div
                    className="yk-search-shared-details-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setDetailsTarget(null)
                    }}
                >
                    <section
                        className="yk-search-shared-details-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="yk-search-shared-details-title"
                    >
                        <header className="yk-search-shared-details-top">
                            <div className="yk-search-shared-details-heading">
                                <ContentTypeIcon type={activeDetailsTarget.type} />
                                <div className="yk-search-shared-details-title-block">
                                    <p className="yk-search-shared-details-meta">
                                        <span>{getContentTypeLabel(activeDetailsTarget.type)}</span>
                                        <span aria-hidden="true">·</span>
                                        <span>{getContentHostname(activeDetailsTarget.link)}</span>
                                    </p>
                                    <h2 id="yk-search-shared-details-title">{activeDetailsTarget.title || 'Untitled resource'}</h2>
                                    {activeDetailsTarget.description?.trim() && (
                                        <p className="yk-search-shared-details-summary">
                                            {getDescriptionPreview(activeDetailsTarget.description, 150)}
                                        </p>
                                    )}
                                    {getResourceTags(activeDetailsTarget).length > 0 && (
                                        <div className="yk-search-shared-details-tags" aria-label="Shared resource tags">
                                            {getResourceTags(activeDetailsTarget).map((tag) => <span key={tag.toLocaleLowerCase()}>#{tag}</span>)}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="yk-search-shared-details-heading-actions">
                                <a className="yk-search-shared-details-open-link" href={activeDetailsTarget.link} target="_blank" rel="noopener noreferrer">
                                    Open Link <span aria-hidden="true">↗</span>
                                </a>
                                <button type="button" className="yk-modal-close" aria-label="Close shared content details" onClick={() => setDetailsTarget(null)}>×</button>
                            </div>
                        </header>

                        <div className="yk-search-shared-details-divider" />
                        <section className="yk-search-shared-details-facts" aria-label="Shared resource details">
                            <div className="yk-search-shared-details-fact">
                                <span className="yk-share-type-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0M14 10.5l1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0M8.5 15l7-7" /></svg></span>
                                <span>Original URL</span>
                                <a href={activeDetailsTarget.link} target="_blank" rel="noopener noreferrer" title={activeDetailsTarget.link}>
                                    {activeDetailsTarget.link}
                                    <svg className="yk-search-shared-details-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
                                </a>
                            </div>
                            <div className="yk-search-shared-details-fact">
                                <ContentTypeIcon type={activeDetailsTarget.type} />
                                <span>Type</span>
                                <strong>{getContentTypeLabel(activeDetailsTarget.type)}</strong>
                            </div>
                        </section>

                        <div className="yk-search-shared-details-divider" />
                        <section className="yk-search-shared-details-description">
                            <svg className="yk-search-shared-details-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8" /></svg>
                            <div>
                                <h3>Description</h3>
                                <ExpandableDescription
                                    key={getResourceKey(activeDetailsTarget)}
                                    text={activeDetailsTarget.description}
                                    className="yk-search-shared-details-description-text"
                                    emptyText="No description has been added to this resource yet."
                                    previewLines={5}
                                    expandableAfter={260}
                                />
                            </div>
                        </section>

                        <footer className="yk-search-shared-details-actions">
                            <a className="yk-search-shared-details-action yk-search-shared-details-action-secondary" href={activeDetailsTarget.link} target="_blank" rel="noopener noreferrer">
                                Open original resource <span aria-hidden="true">↗</span>
                            </a>
                            <button
                                type="button"
                                className="yk-search-shared-details-action yk-search-shared-details-action-primary"
                                disabled={savedKeys.has(getResourceKey(activeDetailsTarget))}
                                onClick={() => {
                                    const resource = activeDetailsTarget
                                    setDetailsTarget(null)
                                    handleSave(resource)
                                }}
                            >
                                {savedKeys.has(getResourceKey(activeDetailsTarget)) ? 'Saved to BrainZen' : 'Save a copy to BrainZen'}
                            </button>
                        </footer>
                    </section>
                </div>
            )}
        </section>
    )
}

function ContentTypeIcon({ type }: { type: string }) {
    const kind = type.trim().toLowerCase()
    let drawing = <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>

    if (['video', 'youtube'].includes(kind)) {
        drawing = <path d="M5 3.5 20 12 5 20.5z" />
    } else if (kind === 'audio') {
        drawing = <><path d="M3 14v-3a9 9 0 0 1 18 0v3" /><rect x="3" y="13" width="4" height="7" rx="2" /><rect x="17" y="13" width="4" height="7" rx="2" /></>
    } else if (kind === 'image') {
        drawing = <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>
    } else if (kind === 'instagram') {
        drawing = <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.8" /></>
    } else if (kind === 'x' || kind === 'tweet') {
        drawing = <path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3L12 14.4 5.4 22H2.3l7.3-8.4L1.9 2h6.4l4.4 6.5L18.9 2Zm-1.1 18h1.7L7.5 3.9H5.7L17.8 20Z" fill="currentColor" stroke="none" />
    } else if (kind === 'reddit') {
        drawing = <>
            <path d="m14.5 5.2 1-2.7 2.5.7" />
            <circle cx="19.2" cy="4.1" r="1.1" />
            <path d="M4.5 10.1c-1.2-1.1-2.8-.4-2.8 1.1 0 1.2.9 2.1 2.1 2.3M19.5 10.1c1.2-1.1 2.8-.4 2.8 1.1 0 1.2-.9 2.1-2.1 2.3" />
            <path d="M4.7 11.4a7.3 6.6 0 1 0 14.6 0 7.3 6.6 0 1 0-14.6 0Z" />
            <circle cx="9" cy="11" r=".7" fill="currentColor" stroke="none" />
            <circle cx="15" cy="11" r=".7" fill="currentColor" stroke="none" />
            <path d="M9.1 14.2c1.6 1.2 4.2 1.2 5.8 0" />
        </>
    } else if (kind === 'pdf') {
        drawing = <>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6" />
            <path d="M7 10h5" />
            <text x="12" y="16.2" textAnchor="middle" fontSize="5.2" fontWeight="700" fill="currentColor" stroke="none">PDF</text>
            <path d="M8 18.5h8" />
        </>
    } else if (kind === 'news') {
        drawing = <>
            <rect x="3" y="4" width="18" height="17" rx="1.5" />
            <path d="M6.5 7.5h5v5h-5z" />
            <path d="M14 8h4M14 11h4M6.5 15h11M6.5 18h11" />
        </>
    } else if (kind === 'facebook') {
        drawing = <>
            <circle cx="12" cy="12" r="9.5" />
            <path d="M13.4 20.8v-7.2h2.5l.4-2.8h-2.9V9c0-.8.3-1.4 1.5-1.4h1.5V5.1c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 4V10.8H8v2.8h2.3v7.2z" fill="currentColor" stroke="none" />
        </>
    } else if (kind === 'chatgpt') {
        drawing = <path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 0 0-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 0 1 .476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.333-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 0 0 5.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0 0 10.205 0a5.947 5.947 0 0 0-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309z" fill="currentColor" fillRule="evenodd" stroke="none" />
    } else if (kind === 'gemini') {
        drawing = <path d="M12 2.8c1.1 5.4 3.8 8.1 9.2 9.2-5.4 1.1-8.1 3.8-9.2 9.2-1.1-5.4-3.8-8.1-9.2-9.2 5.4-1.1 8.1-3.8 9.2-9.2Z" />
    } else if (kind === 'perplexity') {
        drawing = <path d="M22.3977 7.0896h-2.3106V.0676l-7.5094 6.3542V.1577h-1.1554v6.1966L4.4904 0v7.0896H1.6023v10.3976h2.8882V24l6.932-6.3591v6.2005h1.1554v-6.0469l6.9318 6.1807v-6.4879h2.8882V7.0896zm-3.4657-4.531v4.531h-5.355l5.355-4.531zm-13.2862.0676 4.8691 4.4634H5.6458V2.6262zM2.7576 16.332V8.245h7.8476l-6.1149 6.1147v1.9723H2.7576zm2.8882 5.0404v-3.8852h.0001v-2.6488l5.7763-5.7764v7.0111l-5.7764 5.2993zm12.7086.0248-5.7766-5.1509V9.0618l5.7766 5.7766v6.5588zm2.8882-5.0652h-1.733v-1.9723L13.3948 8.245h7.8478v8.087z" fill="currentColor" stroke="none" />
    } else if (kind === 'link') {
        drawing = <><path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0M14 10.5l1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0M8.5 15l7-7" /></>
    }

    return (
        <span className="yk-share-type-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{drawing}</svg>
        </span>
    )
}
