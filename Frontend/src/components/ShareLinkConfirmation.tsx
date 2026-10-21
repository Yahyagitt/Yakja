import '../css/SharedLinksPage.css'

type ShareLinkConfirmationProps = {
    kind: 'content' | 'brain'
    resourceTitle?: string
    isSubmitting: boolean
    error?: string | null
    onCancel: () => void
    onConfirm: () => void
}

export default function ShareLinkConfirmation({
    kind,
    resourceTitle,
    isSubmitting,
    error,
    onCancel,
    onConfirm,
}: ShareLinkConfirmationProps) {
    const isBrain = kind === 'brain'

    return (
        <div
            className="yk-share-create-confirm-backdrop"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !isSubmitting) onCancel()
            }}
        >
            <section
                className="yk-share-create-confirm"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="yk-share-create-confirm-title"
                aria-describedby="yk-share-create-confirm-description"
            >
                <button type="button" className="yk-modal-close yk-share-create-confirm-close" aria-label="Close share confirmation" disabled={isSubmitting} onClick={onCancel}>×</button>
                <span className="yk-share-create-confirm-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0M14 10.5l1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0M8.5 15l7-7" />
                    </svg>
                </span>
                <p className="yk-share-create-confirm-kicker">{isBrain ? 'SHARE BRAINZEN' : 'SHARE CONTENT'}</p>
                <h2 id="yk-share-create-confirm-title">
                    {isBrain ? 'Share your BrainZen library?' : 'Create a share link?'}
                </h2>
                <p id="yk-share-create-confirm-description" className="yk-share-create-confirm-description">
                    {isBrain
                        ? 'Anyone signed in to Yakja who has this link can view your saved resources in read-only mode. If a Shared Brain link already exists, Yakja will reuse it.'
                        : `Create a share link for “${resourceTitle?.trim() || 'this resource'}”? Anyone signed in to Yakja who has the link can view it. The link stays active until you delete it.`}
                </p>
                {error && <p className="yk-share-feedback is-error" role="alert">{error}</p>}
                <div className="yk-share-create-confirm-actions">
                    <button type="button" disabled={isSubmitting} onClick={onCancel}>Cancel</button>
                    <button type="button" disabled={isSubmitting} onClick={onConfirm}>
                        {isSubmitting ? 'Creating link…' : 'Create link'}
                    </button>
                </div>
            </section>
        </div>
    )
}
