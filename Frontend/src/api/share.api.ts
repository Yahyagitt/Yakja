const API_URL: string | undefined = import.meta.env.VITE_API_URL

const SHARE_ID_PATTERN = /^[a-f0-9]{32}$/i

export type ContentShareLink = {
    shareId: string
    url: string
}

export type SharedResource = {
    _id?: string
    link: string
    type: string
    title: string
    description?: string | null
    tags?: Array<string | { title: string }> | null
}

export type BrainShareRecord = {
    shareId: string
    shareType: 'brain'
    createdAt: string
}

export type ContentShareRecord = {
    shareId: string
    shareType: 'content'
    contentId: string | null
    createdAt: string
    content: SharedResource | null
}

export type ShareListingRecord = BrainShareRecord | ContentShareRecord

export type SharedDataResponse = {
    content?: SharedResource
    contents?: SharedResource[]
    message?: string
}

type ApiPayload = {
    shareId?: unknown
    message?: unknown
    shareType?: unknown
    shares?: unknown
    content?: unknown
    contents?: unknown
}

export class ShareApiError extends Error {
    readonly status: number
    readonly code?: string

    constructor(message: string, status: number, code?: string) {
        super(message)
        this.name = 'ShareApiError'
        this.status = status
        this.code = code
    }
}

function assertRequestReady(token: string): void {
    if (!API_URL) throw new Error('VITE_API_URL is not configured.')
    if (!token) throw new Error('Your session could not be verified. Please sign in again.')
}

function shareUrl(shareId: string): string {
    return `${window.location.origin}/share/${encodeURIComponent(shareId)}`
}

async function readPayload(response: Response): Promise<ApiPayload> {
    try {
        return await response.json() as ApiPayload
    } catch {
        return {}
    }
}

function serverMessage(payload: ApiPayload, fallback: string): string {
    return typeof payload.message === 'string' && payload.message.trim()
        ? payload.message
        : fallback
}

function throwShareError(response: Response, payload: ApiPayload, fallback: string): never {
    const message = serverMessage(payload, fallback)
    throw new ShareApiError(message, response.status)
}

function requireShareId(value: unknown): string {
    if (typeof value !== 'string' || !SHARE_ID_PATTERN.test(value)) {
        throw new Error('The server returned an invalid share ID. Please try again.')
    }
    return value
}

export async function createContentShare(contentId: string, token: string): Promise<ContentShareLink> {
    assertRequestReady(token)
    const response = await fetch(`${API_URL}/api/v1/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ shareType: 'content', contentId }),
    })
    const payload = await readPayload(response)
    if (!response.ok) throwShareError(response, payload, 'Could not create a share link.')
    const shareId = requireShareId(payload.shareId)
    return { shareId, url: shareUrl(shareId) }
}

export async function createBrainShare(token: string): Promise<ContentShareLink> {
    assertRequestReady(token)
    const response = await fetch(`${API_URL}/api/v1/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ shareType: 'brain' }),
    })
    const payload = await readPayload(response)
    if (!response.ok) throwShareError(response, payload, 'Could not create a Shared Brain link.')
    const shareId = requireShareId(payload.shareId)
    return { shareId, url: shareUrl(shareId) }
}

export async function deleteContentShare(shareId: string, token: string): Promise<void> {
    assertRequestReady(token)
    if (!SHARE_ID_PATTERN.test(shareId)) throw new Error('This is not a valid Yakja share ID.')
    const response = await fetch(`${API_URL}/api/v1/share/${encodeURIComponent(shareId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
    })
    const payload = await readPayload(response)
    if (!response.ok) {
        if (response.status === 404 && /brain or content not found|share link not found|invalid share link/i.test(serverMessage(payload, ''))) {
            throw new ShareApiError('This share link is no longer active. It may already have been deleted or revoked.', 404, 'SHARE_NOT_ACTIVE')
        }
        throwShareError(response, payload, 'Could not delete the share link.')
    }
}

export async function listShares(shareType: 'content' | 'brain', token: string): Promise<ShareListingRecord[]> {
    assertRequestReady(token)
    const response = await fetch(`${API_URL}/api/v1/share?shareType=${encodeURIComponent(shareType)}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
    })
    const payload = await readPayload(response)
    if (!response.ok) throwShareError(response, payload, 'Could not load shared links.')
    if (!Array.isArray(payload.shares)) return []
    return payload.shares.filter((share): share is ShareListingRecord => {
        if (typeof share !== 'object' || share === null) return false
        const candidate = share as Partial<ShareListingRecord>
        return typeof candidate.shareId === 'string'
            && SHARE_ID_PATTERN.test(candidate.shareId)
            && candidate.shareType === shareType
            && typeof candidate.createdAt === 'string'
    })
}

export async function getSharedData(shareId: string, token: string): Promise<SharedDataResponse> {
    assertRequestReady(token)
    if (!SHARE_ID_PATTERN.test(shareId)) {
        throw new ShareApiError('This is not a valid Yakja share URL or ID.', 400, 'MALFORMED_SHARE_ID')
    }
    const response = await fetch(`${API_URL}/api/v1/share/${encodeURIComponent(shareId)}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
    })
    const payload = await readPayload(response)
    if (!response.ok) {
        // These cases share HTTP 404, but are different to the user: the link may
        // have been deleted/revoked, or the underlying resource may have disappeared.
        const message = serverMessage(payload, '')
        if (response.status === 404 && /content no longer exists|oops the content|resource no longer exists/i.test(message)) {
            throw new ShareApiError('The original shared resource is no longer available.', 404, 'SHARED_RESOURCE_UNAVAILABLE')
        }
        // The current backend physically removes share rows on deletion, so it cannot
        // say whether the owner deleted it or disabled it earlier. Treat absent rows
        // as inactive without incorrectly calling a well-formed URL malformed.
        if (response.status === 404 && /invalid share link|share not found|link not found/i.test(message)) {
            throw new ShareApiError('This share link is no longer active. It may have been deleted or revoked.', 404, 'SHARE_NOT_ACTIVE')
        }
        throwShareError(response, payload, 'Could not load shared content.')
    }
    return payload as SharedDataResponse
}
