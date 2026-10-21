import type { Types } from "mongoose";


// `k` is intentionally backend-controlled.
// It is not part of the user's search request.
//Reciprocal Rank Fusion
const DEFAULT_RRF_K = 60;



// `Types.ObjectId` comes from MongoDB/Mongoose
// because `_id` is returned as an ObjectId by the aggregation pipeline.
type SearchResultBase = {
    _id: Types.ObjectId;
    createdAt: Date;

    link: string;
    type: string;
    title: string;
    description: string | undefined;
    tags: Types.ObjectId[];
    tagTitles: string[];
};


// Connected to: searchLexically() in search.utils.ts
type LexicalResult = SearchResultBase & {
    lexicalScore: number;
};



// Connected to: searchSemantically() in search.utils.ts
type SemanticResult = SearchResultBase & {
    semanticScore: number;
};


// Internal representation after the two retrieval lists have been merged.
// The final RRF score is stored here.
type HybridResult = SearchResultBase & {
    lexicalRank?: number;
    semanticRank?: number;
    lexicalScore?: number;
    semanticScore?: number;
    hybridScore: number;
};



// This guard protects the utility itself if the function is ever called with an invalid internal configuration.
function validateRrfK(k: number): void {

    if (!Number.isFinite(k) || k <= 0) {

        throw new Error(
            "RRF k must be a positive finite number"
        );

    }

}


// Primary ordering:
//   1. higher hybridScore
//
// Tie-breakers:
//   2. better best rank
//   3. better lexical rank
//   4. better semantic rank
//   5. deterministic _id ordering
function compareHybridResults(
    a: HybridResult,
    b: HybridResult
): number {

    // Higher hybridScore comes first.
    if (a.hybridScore !== b.hybridScore) {

        return b.hybridScore - a.hybridScore;

    }

    // Look at the best rank the document achieved in either retrieval system.
    // A document appearing in only one list simply has Infinity for its missing rank.
    const aBestRank = Math.min(
        a.lexicalRank ?? Infinity,
        a.semanticRank ?? Infinity
    );

    const bBestRank = Math.min(
        b.lexicalRank ?? Infinity,
        b.semanticRank ?? Infinity
    );


    if (aBestRank !== bBestRank) {

        return aBestRank - bBestRank;

    }

    // If the best ranks are still identical, compare lexical rank.
    const aLexicalRank =
        a.lexicalRank ?? Infinity;

    const bLexicalRank =
        b.lexicalRank ?? Infinity;


    if (aLexicalRank !== bLexicalRank) {

        return aLexicalRank - bLexicalRank;

    }

    // Compare semantic rank.
    const aSemanticRank =
        a.semanticRank ?? Infinity;

    const bSemanticRank =
        b.semanticRank ?? Infinity;


    if (aSemanticRank !== bSemanticRank) {

        return aSemanticRank - bSemanticRank;

    }

    // `_id` gives us a deterministic final order.
    // This is NOT a relevance signal.
    // It only guarantees that completely tied records have a repeatable order.
    return a._id.toString().localeCompare(
        b._id.toString()
    );

}


// Calculate the RRF contribution for one rank.
// Formula: 1 / (k + rank)
// Rank is 1-based. meaning the absolute top document in a search list starts at rank 1 (not rank 0). index + 1
function calculateRrfContribution(
    rank: number,
    k: number
): number {

    return 1 / (k + rank);

}


function hybridSearch(
    lexicalResults: LexicalResult[],
    semanticResults: SemanticResult[],
    k = DEFAULT_RRF_K
): HybridResult[] {

    validateRrfK(k);

    //if both empty return []

    if (
        lexicalResults.length === 0 &&
        semanticResults.length === 0
    ) {
        return [];
    }

    // `_id` is the identity of a content document.
    //
    // Using a Map means that if the same content appears in both retrieval lists, both entries are merged into ONE record.
    const candidates = new Map<
        string,
        HybridResult
    >();

    lexicalResults.forEach(
        (result, index) => {

            const id = result._id.toString();

            const lexicalRank = index + 1;

            const lexicalContribution =
                calculateRrfContribution(
                    lexicalRank,
                    k
                );


            const existing =
                candidates.get(id);


            if (existing) {
                existing.lexicalRank =
                    lexicalRank;
                existing.lexicalScore =
                    result.lexicalScore;
                existing.hybridScore +=
                    lexicalContribution;

            } else {
                // NEW RECORD
                // First time this document has appeared.
                candidates.set(
                    id,
                    {
                        _id: result._id,
                        link: result.link,
                        type: result.type,
                        title: result.title,
                        description: result.description,
                        tags: result.tags,
                        tagTitles: result.tagTitles,
                        createdAt: result.createdAt,

                        lexicalRank,
                        lexicalScore:
                            result.lexicalScore,

                        hybridScore:
                            lexicalContribution
                    }
                );

            }

        }
    );


    // If the document already exists in the Map, we add the semantic contribution to its existing hybrid score.
    // This is the actual fusion operation.
    semanticResults.forEach(
        (result, index) => {

            const id = result._id.toString();

            const semanticRank = index + 1;

            const semanticContribution =
                calculateRrfContribution(
                    semanticRank,
                    k
                );


            const existing =
                candidates.get(id);


            if (existing) {
                // The document appeared in BOTH
                // retrieval systems.
                // Its final RRF score receives both contributions.
                existing.semanticRank =
                    semanticRank;

                existing.semanticScore =
                    result.semanticScore;

                existing.hybridScore +=
                    semanticContribution;

            } else {
                // The document appeared only in semantic retrieval.
                candidates.set(
                    id,
                    {
                        _id: result._id,
                        link: result.link,
                        type: result.type,
                        title: result.title,
                        description: result.description,
                        tags: result.tags,
                        tagTitles: result.tagTitles,
                        createdAt: result.createdAt,

                        semanticRank,
                        semanticScore:
                            result.semanticScore,

                        hybridScore:
                            semanticContribution
                    }
                );

            }

        }
    );

    //This ensures that the document with the highest fused RRF score (the most relevant match combining both lexical and semantic searches) lands at index 0
    return Array.from(
        candidates.values()
    ).sort(
        compareHybridResults
    );

}


export {
    hybridSearch
};

export type {
    LexicalResult,
    SemanticResult,
    HybridResult
};