export type SearchResult = {
    _id: string;
    createdAt: string;
    link: string;
    type: string;
    title: string;
    description?: string;
    tags: string[];
    tagTitles: string[];
    lexicalRank?: number
    lexicalScore?: number;
    semanticRank?: number
    semanticScore?: number;
    hybridScore: number
};

export type SearchRequest = {
    query: string
    embedding: number[]
    filters?: SearchFilters
    // Final number of results requested by the
    limit?: number

}


export type SearchMode = 'hybrid' | 'lexical' | 'semantic'

export type SearchResponse = {
    message: string;
    searchMode?: SearchMode;
    results: SearchResult[]
};


export type SearchFilters = {

    // Filter by exact content type.
    type?: string

    // Multiple requested tags: tag1 OR tag2 OR ...
    tags?: string[]

}


export type searchMode = "hybrid" | "lexical" | "semantic"