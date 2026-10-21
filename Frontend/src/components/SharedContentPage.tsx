import { useEffect, useState } from 'react'
import { useAuth } from '@clerk/react'

import '../css/SharedContentPage.css'

const API_URL: string | undefined = import.meta.env.VITE_API_URL

type SharedResource = {
    _id?: string
    link: string
    type: string
    title: string
    description?: string | null
    tags?: Array<string | { title: string }> | null
}

type ShareResponse = {
    content?: SharedResource
    contents?: SharedResource[]
    message?: string
}

function signInUrl(shareId: string): string {
    const returnTo = `/share/${shareId}`
    return `/?view=signin&returnTo=${encodeURIComponent(returnTo)}`
}

export default function SharedContentPage({ shareId }: { shareId: string }) {
    const { isLoaded, isSignedIn, getToken } = useAuth()
    const isMalformedShareId = !/^[a-f0-9]{32}$/i.test(shareId)
    const [resources, setResources] = useState<SharedResource[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const controller = new AbortController()

        async function load() {
            if (!isLoaded) return
            if (isMalformedShareId) {
                setError('This is not a valid Yakja share link.')
                setResources([])
                setLoading(false)
                return
            }
            if (!isSignedIn) return

            try {
                if (!API_URL) throw new Error('The app server is not configured.')
                const token = await getToken()
                if (!token) throw new Error('Your session could not be verified. Please sign in again.')

                const response = await fetch(`${API_URL}/api/v1/share/${encodeURIComponent(shareId)}`, {
                    signal: controller.signal,
                    headers: { Authorization: `Bearer ${token}` },
                })
                let data: ShareResponse = {}
                try { data = await response.json() as ShareResponse } catch { /* handled by response check below */ }

                if (!response.ok) {
                    if (response.status === 400) throw new Error('This is not a valid Yakja share link.')
                    if (response.status === 401 || response.status === 403) {
                        throw new Error('Sign in to Yakja again to view this shared content.')
                    }
                    if (response.status === 404 && /content no longer exists|oops the content|resource no longer exists/i.test(data.message ?? '')) {
                        throw new Error('The original shared resource is no longer available.')
                    }
                    if (response.status === 404 && /invalid share link|share link not found|link not found/i.test(data.message ?? '')) {
                        throw new Error('This share link is no longer active. It may have been deleted or revoked.')
                    }
                    throw new Error(data.message ?? 'This share link is unavailable.')
                }
                const sharedResources = data.content ? [data.content] : (data.contents ?? [])
                if (sharedResources.length === 0) throw new Error('This share link does not contain any available resources.')
                setResources(sharedResources)
                setError(null)
            } catch (caughtError) {
                if (controller.signal.aborted) return
                setError(caughtError instanceof Error ? caughtError.message : 'Could not load shared content.')
            } finally {
                if (!controller.signal.aborted && isLoaded) setLoading(false)
            }
        }

        void load()
        return () => controller.abort()
    }, [shareId, isLoaded, isSignedIn, isMalformedShareId, getToken])

    useEffect(() => {
        if (!isLoaded || !isSignedIn || isMalformedShareId || !API_URL) return
        let checking = false
        let cancelled = false
        let currentController: AbortController | null = null

        const revalidate = async () => {
            if (checking || document.visibilityState === 'hidden') return
            checking = true
            const controller = new AbortController()
            currentController = controller
            try {
                const token = await getToken()
                if (!token || cancelled) return
                const response = await fetch(`${API_URL}/api/v1/share/${encodeURIComponent(shareId)}`, {
                    signal: controller.signal,
                    headers: { Authorization: `Bearer ${token}` },
                })
                if (cancelled || controller.signal.aborted) return
                if (!response.ok && (response.status === 404 || response.status === 401 || response.status === 403)) {
                    const data = await response.json().catch(() => ({})) as ShareResponse
                    setResources([])
                    if (response.status === 401 || response.status === 403) {
                        setError('Sign in to Yakja again to view this shared content.')
                    } else if (/content no longer exists|oops the content|resource no longer exists/i.test(data.message ?? '')) {
                        setError('The original shared resource is no longer available.')
                    } else {
                        setError('This share link is no longer active. It may have been deleted or revoked.')
                    }
                    setLoading(false)
                }
            } catch {
                // A transient focus-time network error shouldn't erase a previously valid view.
            } finally {
                if (currentController === controller) currentController = null
                checking = false
            }
        }

        window.addEventListener('focus', revalidate)
        document.addEventListener('visibilitychange', revalidate)
        const intervalId = window.setInterval(() => { void revalidate() }, 30_000)
        return () => {
            cancelled = true
            window.clearInterval(intervalId)
            window.removeEventListener('focus', revalidate)
            document.removeEventListener('visibilitychange', revalidate)
            currentController?.abort()
        }
    }, [shareId, isLoaded, isSignedIn, isMalformedShareId, getToken])

    const needsSignIn = isLoaded && !isSignedIn && !isMalformedShareId

    return (
        <main className="yk-shared-page">
            <header className="yk-shared-header">
                <a className="yk-shared-brand" href="/" aria-label="Yakja home"><span>Y</span> Yakja</a>
                <span>SHARED KNOWLEDGE</span>
            </header>
            <section className="yk-shared-content">
                {!isLoaded ? (
                    <div className="yk-shared-state" role="status">Opening shared resources…</div>
                ) : isMalformedShareId ? (
                    <div className="yk-shared-state yk-shared-error">
                        <p className="yk-shared-eyebrow">INVALID SHARE LINK</p>
                        <h1>This share link is not valid</h1>
                        <p>Check that the URL contains a valid Yakja share ID.</p>
                        <a href="/">Go to Yakja</a>
                    </div>
                ) : needsSignIn ? (
                    <div className="yk-shared-state yk-shared-signin">
                        <p className="yk-shared-eyebrow">SIGN-IN REQUIRED</p>
                        <h1>Knowledge shared with you.</h1>
                        <p>This shared link can be viewed by Yakja members who are signed in. Sign in to your account to continue.</p>
                        <a href={signInUrl(shareId)}>Sign in to view content <span aria-hidden="true">↗</span></a>
                    </div>
                ) : loading ? (
                    <div className="yk-shared-state" role="status">Opening shared resources…</div>
                ) : error ? (
                    <div className="yk-shared-state yk-shared-error">
                        <p className="yk-shared-eyebrow">LINK UNAVAILABLE</p>
                        <h1>This share link can’t be opened</h1>
                        <p>{error}</p>
                        <a href="/">Go to Yakja</a>
                    </div>
                ) : (
                    <>
                        <p className="yk-shared-eyebrow">SHARED FROM YAKJA</p>
                        <h1>{resources.length === 1 ? 'A resource worth keeping.' : 'A collection of saved resources.'}</h1>
                        <p className="yk-shared-intro">Knowledge shared with you. Open any resource to explore the original source.</p>
                        <div className="yk-shared-list">
                            {resources.map((resource, index) => {
                                const tags = (resource.tags ?? []).map((tag) => typeof tag === 'string' ? tag : tag.title)
                                let hostname = resource.link
                                try { hostname = new URL(resource.link).hostname.replace(/^www\./i, '') } catch { /* retain the URL as fallback */ }
                                return (
                                    <article className="yk-shared-card" key={resource._id ?? `${resource.link}-${index}`}>
                                        <div className="yk-shared-meta"><span>{resource.type || 'Resource'}</span><span>{hostname}</span></div>
                                        <h2>{resource.title || 'Untitled resource'}</h2>
                                        {resource.description && <p>{resource.description}</p>}
                                        {tags.length > 0 && <div className="yk-shared-tags">{tags.map((tag) => <span key={tag}>#{tag}</span>)}</div>}
                                        <a className="yk-shared-open" href={resource.link} target="_blank" rel="noopener noreferrer">Open original resource <span aria-hidden="true">↗</span></a>
                                    </article>
                                )
                            })}
                        </div>
                    </>
                )}
            </section>
            <footer className="yk-shared-footer">Organized with Yakja · Your knowledge, one universe.</footer>
        </main>
    )
}
