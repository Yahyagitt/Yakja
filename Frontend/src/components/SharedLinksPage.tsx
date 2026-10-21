import { useEffect, useState } from 'react'
import { useAuth } from '@clerk/react'

import BrainZenIcon from './brainzen/BrainZenIcon'
import ShareLinkConfirmation from './ShareLinkConfirmation'
import { createBrainShare, deleteContentShare, listShares } from '../api/share.api'
import type { BrainShareRecord, ContentShareRecord, ShareListingRecord } from '../api/share.api'
import { getContentHostname, getContentTypeLabel } from './brainzen/brainzenContentUtils'
import { formatRelativeDate } from '../utils/formatRelativeDate'
import '../css/SharedLinksPage.css'

type SharedLinksPageProps = {
    isActive: boolean
    hidden?: boolean
    onShareRevoked?: (shareId: string) => void
}

type ShareTab = 'content' | 'brain'

function shareUrl(shareId: string): string {
    return `${window.location.origin}/share/${encodeURIComponent(shareId)}`
}

async function copyText(value: string): Promise<void> {
    if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable in this browser.')
    }
    await navigator.clipboard.writeText(value)
}

function sortShareRecords<T extends { createdAt: string }>(records: T[], order: 'newest' | 'oldest'): T[] {
    return [...records].sort((left, right) => {
        const leftTime = Date.parse(left.createdAt)
        const rightTime = Date.parse(right.createdAt)
        if (!Number.isFinite(leftTime) && !Number.isFinite(rightTime)) return 0
        if (!Number.isFinite(leftTime)) return 1
        if (!Number.isFinite(rightTime)) return -1
        return order === 'newest' ? rightTime - leftTime : leftTime - rightTime
    })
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

export default function SharedLinksPage({ isActive, hidden = false, onShareRevoked }: SharedLinksPageProps) {
    const { getToken } = useAuth()
    const [activeTab, setActiveTab] = useState<ShareTab>('content')
    const [contentShares, setContentShares] = useState<ContentShareRecord[]>([])
    const [brainShares, setBrainShares] = useState<BrainShareRecord[]>([])
    const [isLoading, setIsLoading] = useState(false)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [actionError, setActionError] = useState<string | null>(null)
    const [statusMessage, setStatusMessage] = useState<string | null>(null)
    const [reloadNonce, setReloadNonce] = useState(0)
    const [pendingDelete, setPendingDelete] = useState<ShareListingRecord | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [isCreatingBrainShare, setIsCreatingBrainShare] = useState(false)
    const [isBrainShareConfirmOpen, setIsBrainShareConfirmOpen] = useState(false)
    const [brainShareCreateError, setBrainShareCreateError] = useState<string | null>(null)
    const [copiedShareId, setCopiedShareId] = useState<string | null>(null)
    const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest')
    const sortedContentShares = sortShareRecords(contentShares, sortOrder)
    const sortedBrainShares = sortShareRecords(brainShares, sortOrder)

    useEffect(() => {
        if (!isActive) return
        let cancelled = false

        async function loadShares() {
            setIsLoading(true)
            setLoadError(null)
            setActionError(null)
            try {
                const token = await getToken()
                if (!token) throw new Error('Your session could not be verified. Please sign in again.')
                const records = await listShares(activeTab, token)
                if (cancelled) return
                if (activeTab === 'content') {
                    setContentShares(records.filter((share): share is ContentShareRecord => share.shareType === 'content'))
                } else {
                    setBrainShares(records.filter((share): share is BrainShareRecord => share.shareType === 'brain'))
                }
            } catch (caughtError) {
                if (cancelled) return
                setLoadError(caughtError instanceof Error ? caughtError.message : 'Could not load shared links.')
            } finally {
                if (!cancelled) setIsLoading(false)
            }
        }

        const startTimeout = window.setTimeout(() => { void loadShares() }, 0)
        return () => {
            cancelled = true
            window.clearTimeout(startTimeout)
        }
    }, [activeTab, getToken, isActive, reloadNonce])

    async function handleCopy(shareId: string) {
        setCopiedShareId(null)
        setStatusMessage(null)
        setActionError(null)
        try {
            await copyText(shareUrl(shareId))
            setCopiedShareId(shareId)
            setStatusMessage('Share link copied to clipboard.')
            setActionError(null)
        } catch (caughtError) {
            setActionError(caughtError instanceof Error ? caughtError.message : 'Could not copy the share link.')
        }
    }


    async function confirmCreateBrainShare() {
        if (isCreatingBrainShare) return
        setIsCreatingBrainShare(true)
        setBrainShareCreateError(null)
        setActionError(null)
        setStatusMessage(null)
        try {
            const token = await getToken()
            if (!token) throw new Error('Your session could not be verified. Please sign in again.')
            await createBrainShare(token)
            setIsBrainShareConfirmOpen(false)
            setStatusMessage('Shared Brain link created.')
            setReloadNonce((current) => current + 1)
        } catch (caughtError) {
            setBrainShareCreateError(caughtError instanceof Error ? caughtError.message : 'Could not create a Shared Brain link.')
        } finally {
            setIsCreatingBrainShare(false)
        }
    }

    async function confirmDelete() {
        if (!pendingDelete) return
        setIsDeleting(true)
        setActionError(null)
        setStatusMessage(null)
        try {
            const token = await getToken()
            if (!token) throw new Error('Your session could not be verified. Please sign in again.')
            await deleteContentShare(pendingDelete.shareId, token)
            onShareRevoked?.(pendingDelete.shareId)
            setPendingDelete(null)
            setStatusMessage('Share link deleted. The original content remains in BrainZen.')
            setReloadNonce((current) => current + 1)
        } catch (caughtError) {
            setActionError(caughtError instanceof Error ? caughtError.message : 'Could not delete the share link.')
        } finally {
            setIsDeleting(false)
        }
    }


    return (
        <section className="yk-share-manager" hidden={hidden} aria-label="Shared links management">
            <header className="yk-share-manager-hero">
                <div className="yk-share-manager-hero-copy">
                    <p className="yk-share-eyebrow"><span /> {activeTab === 'content' ? 'SHARED LINKS' : 'SHARED LINKS'}</p>
                    <h1>{activeTab === 'content' ? 'Content Links' : <>Shared <em>Brain</em></>}</h1>
                    <p>{activeTab === 'content' ? "Manage links you've shared for individual resources." : 'Your BrainZen library, shared as a read-only view.'}</p>
                </div>
            </header>

            <div className="yk-share-manager-body">
                <div className="yk-share-tabs" role="tablist" aria-label="Shared link category">
                    <button type="button" role="tab" aria-selected={activeTab === 'content'} className={activeTab === 'content' ? 'is-active' : ''} onClick={() => { setActiveTab('content'); setStatusMessage(null); setActionError(null) }}>Content Links</button>
                    <button type="button" role="tab" aria-selected={activeTab === 'brain'} className={activeTab === 'brain' ? 'is-active' : ''} onClick={() => { setActiveTab('brain'); setStatusMessage(null); setActionError(null) }}>Shared Brain</button>
                </div>

                {statusMessage && <p className="yk-share-feedback is-success" role="status">{statusMessage}</p>}
                {actionError && <p className="yk-share-feedback is-error" role="alert">{actionError}</p>}

                <section className="yk-share-list-panel" aria-label={activeTab === 'content' ? 'Content share links' : 'Shared Brain link'}>
                    <header className="yk-share-list-heading">
                        <span>{activeTab === 'content' ? `${contentShares.length} shared ${contentShares.length === 1 ? 'link' : 'links'}` : `${brainShares.length} shared Brain ${brainShares.length === 1 ? 'link' : 'links'}`}</span>
                        <div className="yk-share-heading-actions">
                            <button className="yk-share-refresh yk-share-sort-button" type="button" onClick={() => setSortOrder((current) => current === 'newest' ? 'oldest' : 'newest')} disabled={isLoading} aria-label={`Switch shared links to ${sortOrder === 'newest' ? 'oldest' : 'newest'} first`} title={`Switch to ${sortOrder === 'newest' ? 'oldest' : 'newest'} first`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M4.5 7.5 8 4l3.5 3.5M16 20V4m-3.5 12.5L16 20l3.5-3.5" /></svg></button>
                            <button className="yk-share-refresh" type="button" onClick={() => setReloadNonce((current) => current + 1)} disabled={isLoading} aria-label="Refresh shared links" title="Refresh"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9a7 7 0 0 1 11.7-2L20 12M4 12l2.7 5a7 7 0 0 0 11.7-2" /></svg></button>
                        </div>
                    </header>

                    {isLoading ? (
                        <div className="yk-share-empty" role="status">Loading your shared links…</div>
                    ) : loadError ? (
                        <div className="yk-share-empty yk-share-empty-error"><p>{loadError}</p><button type="button" onClick={() => setReloadNonce((current) => current + 1)}>Try again</button></div>
                    ) : activeTab === 'content' ? (
                        contentShares.length === 0 ? (
                            <div className="yk-share-empty"><h2>No content links yet</h2><p>Use Share / Copy link on a BrainZen resource to create a link. It will appear here.</p></div>
                        ) : (
                            <div className="yk-share-rows">
                                {sortedContentShares.map((record) => {
                                    const content = record.content
                                    return (
                                        <article className="yk-share-row" key={record.shareId}>
                                            <ContentTypeIcon type={content?.type ?? 'article'} />
                                            <div className="yk-share-row-copy">
                                                <div className="yk-share-row-meta"><span>{getContentTypeLabel(content?.type ?? 'other')}</span><b>·</b><span>{content ? getContentHostname(content.link) : 'Unavailable resource'}</span></div>
                                                <h2>{content?.title || 'Shared resource no longer available'}</h2>
                                                {content?.description && <p>{content.description}</p>}
                                                <p className="yk-share-created"><svg className="yk-share-calendar-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg> Shared {formatRelativeDate(record.createdAt)}</p>
                                            </div>
                                            <div className="yk-share-row-actions">
                                                <a className={`yk-share-open-button${!content ? ' is-disabled' : ''}`} href={content ? shareUrl(record.shareId) : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!content} onClick={(event) => { if (!content) event.preventDefault() }}>
                                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>Open Link
                                                </a>
                                                <button type="button" className={`yk-share-copy-icon${copiedShareId === record.shareId ? ' is-copied' : ''}`} aria-label={copiedShareId === record.shareId ? `Share link copied for ${content?.title ?? 'content'}` : `Copy share link for ${content?.title ?? 'unavailable content'}`} title={copiedShareId === record.shareId ? 'Copied to clipboard' : 'Copy share link'} onClick={() => void handleCopy(record.shareId)}><svg viewBox="0 0 24 24" aria-hidden="true">{copiedShareId === record.shareId ? <path d="m5 12 4 4L19 6" /> : <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>}</svg></button>
                                                <button type="button" className="yk-share-delete-icon" aria-label={`Delete share link for ${content?.title ?? 'unavailable content'}`} onClick={() => setPendingDelete(record)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 10v7M14 10v7" /></svg></button>
                                            </div>
                                        </article>
                                    )
                                })}
                            </div>
                        )
                    ) : brainShares.length === 0 ? (
                        <div className="yk-share-empty"><h2>Your Brain is not shared yet</h2><p>Create a Shared Brain link to let other signed-in Yakja users view your library.</p><button type="button" className="yk-share-empty-primary" disabled={isCreatingBrainShare} onClick={() => { setBrainShareCreateError(null); setIsBrainShareConfirmOpen(true) }}>Create Shared Brain link</button></div>
                    ) : (
                        <div className="yk-share-brain-card">
                            <div className="yk-share-brain-icon"><BrainZenIcon name="database" size={52} /></div>
                            <div className="yk-share-brain-content">
                                <h2>Your Shared Brain</h2>
                                <p>Anyone signed in to Yakja who has this link can view the content in your BrainZen library.</p>
                                <p className="yk-share-created"><svg className="yk-share-calendar-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg> Created {formatRelativeDate(sortedBrainShares[0].createdAt)}</p>
                                <div className="yk-share-url-field"><BrainZenIcon name="link" size={20} /><span title={shareUrl(sortedBrainShares[0].shareId)}>{shareUrl(sortedBrainShares[0].shareId)}</span><button type="button" className={copiedShareId === sortedBrainShares[0].shareId ? 'is-copied' : ''} onClick={() => void handleCopy(sortedBrainShares[0].shareId)} aria-label={copiedShareId === sortedBrainShares[0].shareId ? 'Shared Brain link copied' : 'Copy Shared Brain link'} title={copiedShareId === sortedBrainShares[0].shareId ? 'Copied to clipboard' : 'Copy link'}><svg viewBox="0 0 24 24" aria-hidden="true">{copiedShareId === sortedBrainShares[0].shareId ? <path d="m5 12 4 4L19 6" /> : <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>}</svg><span>{copiedShareId === sortedBrainShares[0].shareId ? 'Copied!' : 'Copy'}</span></button></div>
                            </div>
                            <div className="yk-share-row-actions yk-share-brain-actions">
                                <a className="yk-share-open-button" href={shareUrl(sortedBrainShares[0].shareId)} target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>Open Link</a>
                                <button type="button" className="yk-share-delete-icon" aria-label="Delete Shared Brain link" onClick={() => setPendingDelete(brainShares[0])}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 10v7M14 10v7" /></svg></button>
                            </div>
                        </div>
                    )}
                </section>
            </div>

            {isBrainShareConfirmOpen && (
                <ShareLinkConfirmation
                    kind="brain"
                    isSubmitting={isCreatingBrainShare}
                    error={brainShareCreateError}
                    onCancel={() => { if (!isCreatingBrainShare) { setIsBrainShareConfirmOpen(false); setBrainShareCreateError(null) } }}
                    onConfirm={() => void confirmCreateBrainShare()}
                />
            )}

            {pendingDelete && (
                <div className="yk-share-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !isDeleting) setPendingDelete(null) }}>
                    <section className="yk-share-confirm" role="alertdialog" aria-modal="true" aria-labelledby="yk-share-confirm-title">
                        <button type="button" className="yk-modal-close yk-confirm-close" aria-label="Close share deletion confirmation" disabled={isDeleting} onClick={() => { setPendingDelete(null); setActionError(null) }}>×</button>
                        <span className="yk-share-confirm-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 10v7M14 10v7" /></svg></span>
                        <h2 id="yk-share-confirm-title">Are you sure?</h2>
                        <p>You want to permanently delete this?</p>
                        {actionError && <p className="yk-share-feedback is-error" role="alert">{actionError}</p>}
                        <div className="yk-share-confirm-actions"><button type="button" disabled={isDeleting} onClick={() => setPendingDelete(null)}>No</button><button type="button" disabled={isDeleting} onClick={() => void confirmDelete()}>{isDeleting ? 'Deleting…' : 'Yes'}</button></div>
                    </section>
                </div>
            )}
        </section>
    )

}