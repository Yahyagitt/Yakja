import type {
    CreateContentRequest,
    CreateContentResponse,
    UpdateContentRequest,
    UpdateContentResponse
} from "../types/content.types"


export class ContentApiError extends Error {
    status: number

    constructor(message: string, status: number) {
        super(message)
        this.status = status
        this.name = "ContentApiError"
    }
}


const API_URL = import.meta.env.VITE_API_URL


export async function createContent(
    payload: CreateContentRequest,
    token: string
): Promise<CreateContentResponse> {

    if (!token) {
        throw new Error(
            "Authentication token is missing. Please sign in again."
        )
    }

    const response = await fetch(
        `${API_URL}/api/v1/content`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        }
    )

    const data: CreateContentResponse = await response.json()

    if (!response.ok) {
        throw new Error(data.message)
    }

    return data
}


export async function updateContent(
    id: string,
    payload: UpdateContentRequest,
    token: string
): Promise<UpdateContentResponse> {

    if (!token) {
        throw new Error(
            "Authentication token is missing. Please sign in again."
        )
    }

    const response = await fetch(
        `${API_URL}/api/v1/content/${id}`,
        {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        }
    )

    const data: UpdateContentResponse = await response.json()

    if (!response.ok) {
        throw new ContentApiError(
            data.message,
            response.status
        )
    }

    return data
}

export async function deleteContent(
    id: string,
    token: string
): Promise<{ message: string }> {
    if (!token) {
        throw new Error("Authentication token is missing. Please sign in again.")
    }

    const response = await fetch(
        `${API_URL}/api/v1/delete-content/${encodeURIComponent(id)}`,
        {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
        }
    )

    let data: { message?: string } = {}
    try {
        data = await response.json() as { message?: string }
    } catch {
        // Preserve a useful fallback if the server returns an empty response.
    }

    if (!response.ok) {
        throw new ContentApiError(
            data.message ?? "Failed to delete content",
            response.status,
        )
    }

    return { message: data.message ?? "Content deleted successfully" }
}
