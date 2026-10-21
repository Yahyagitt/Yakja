import {
    generateEmbedding
} from "../utils/generateEmbeddings";

import type { 
    SearchResponse, 
    SearchFilters,
    SearchRequest 
} from "../types/search.types";

const API_URL = import.meta.env.VITE_API_URL;


export async function searchContent(
    query: string,
    token: string,
    filters?: SearchFilters,
    limit?: number
): Promise<SearchResponse> {

    const normalizedQuery = query.trim();

    if (!normalizedQuery) {
        throw new Error(
            "Search query cannot be empty"
        );
    }

    if (!token) {
        throw new Error(
            "Authentication token is missing. Please sign in again."
        );
    }


    const embedding =
        await generateEmbedding(
            normalizedQuery
        );


    const payload: SearchRequest = {

        query,
        embedding,
        ...(filters !== undefined
            ? { filters }
            : {}),
        ...(limit !== undefined
            ? { limit }
            : {})

    };


    const response = await fetch(
        `${API_URL}/api/v1/search`,
        {
            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },

            body: JSON.stringify(payload)
        }
    );

    const data: SearchResponse =
        await response.json();

    if (!response.ok) {
        throw new Error(
            data.message ?? "Search failed"
        );
    }

    return data;
}