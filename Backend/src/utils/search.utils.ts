import mongoose from "mongoose";

import contentModel from "../models/content.models.js";
import {
    buildLexicalTextQuery,
    buildSemanticScoreMatchStage,
    MIN_SEMANTIC_SCORE
} from "./searchQuery.utils.js";



/*
 this is the candidate pool that Block 4 can later combine
with semantic candidates.
*/
const DEFAULT_LEXICAL_LIMIT = 20;
const DEFAULT_SEMANTIC_LIMIT = 20;
const DEFAULT_SEMANTIC_CANDIDATES = 400;

type SearchFilters = {
    type?: string;
    tags?: string[];
};

const SEARCH_MAX_TIME_MS = 5000;


function buildLexicalFilters(
    userId: string,
    filters?: SearchFilters
) {

    const filterClauses: Record<string, unknown>[] = [

        // Every lexical search is restricted to the authenticated user's content.
        {
            equals: {
                path: "userId",
                value: new mongoose.Types.ObjectId(userId)
            }
        }

    ];



    // If a type filter was supplied, require the document's type to exactly match it.
    // `filter` means this constraint does not contribute to the lexical score.
    if (filters?.type) {

        filterClauses.push({
            equals: {
                path: "type",
                value: filters.type
            }
        });

    }


    // tags = ["backend", "security"]
    // means: backend OR security
    // The nested compound is itself placed inside the outer `filter`, so it remains an eligibility constraint rather than affecting lexical relevance.
    if (filters?.tags && filters.tags.length > 0) {

        filterClauses.push({
            compound: {
                should: filters.tags.map((tag) => ({
                    equals: {
                        path: "tagTitles",
                        value: tag
                    }
                })),
                minimumShouldMatch: 1
            }
        });

    }


    return filterClauses;
}


async function searchLexically(
    query: string,
    userId: string,
    limit = DEFAULT_LEXICAL_LIMIT,
    filters?: SearchFilters
) {

    /*
        userId comes from req.userId, which is a string.
        But content.userId is stored as MongoDB ObjectId.
        Atlas Search's equals operator therefore needs
        the filter value as an ObjectId.
        So getting the userId from the content as is imp.
    */
    if (!mongoose.Types.ObjectId.isValid(userId)) {
        throw new Error("Invalid user id");
    }

    // const userObjectId =
    //     new mongoose.Types.ObjectId(userId);


    // Now the filter construction is separated into buildLexicalFilters()
    // so optional filters can be added without cluttering the aggregation stage.
    const lexicalFilters =
        buildLexicalFilters(userId, filters);

    // Keep natural-language cleanup limited to lexical retrieval. Semantic
    // retrieval still receives the embedding of the user's complete query.
    const lexicalTextQuery =
        buildLexicalTextQuery(query);

    // A query made entirely of low-information words cannot produce useful
    // lexical matches. The semantic branch can still return relevant results.
    if (!lexicalTextQuery) {
        return [];
    }

    /*
        "must" determines lexical relevance.
        "filter" determines eligibility.
        The filter does NOT contribute to the lexical score.
    */
    const results = await contentModel.aggregate([

        {
            $search: {
                index: "brainzen_lexical",

                compound: {

                    /*
                        One-term searches use a direct text query.
                        Two-term searches require both terms.
                        Longer questions require sufficient overlap
                        across meaningful terms.
                    */
                    must: [lexicalTextQuery],

                    /*
                       eligibility
                    */
                    filter: lexicalFilters
                }
            }
        },


        /*
            $search returns matching documents ordered by
            their Search relevance.
            limit = Candidate pool
        */
        {
            $limit: limit
        },


        /*
            We explicitly choose which fields leave the
            lexical retrieval stage.
            embedding is not needed by the lexical result.
            userId has already served its filtering purpose.
            _id IS returned because the frontend will eventually
            need it when the user opens a specific content item.
        */
        {
            $project: {
                _id: 1,
                link: 1,
                type: 1,
                title: 1,
                description: 1,
                tags: 1,
                tagTitles: 1,
                createdAt: 1,

                /*
                    MongoDB exposes the lexical relevance score
                    through the searchScore metadata value.
                    This score belongs to lexical retrieval only.
                */
                lexicalScore: {
                    $meta: "searchScore"
                }
            }
        }

    ])
        .option({
            maxTimeMS:
                SEARCH_MAX_TIME_MS
        });

    return results;
}


// DEFAULT_SEMANTIC_LIMIT is the maximum number of semantic results retrieved.
// DEFAULT_SEMANTIC_CANDIDATES is the ANN exploration breadth.
async function searchSemantically(
    embedding: number[],
    userId: string,
    limit = DEFAULT_SEMANTIC_LIMIT,
    numCandidates = DEFAULT_SEMANTIC_CANDIDATES,
    filters?: SearchFilters,
    semanticScoreThreshold = MIN_SEMANTIC_SCORE
) {

    if (embedding.length !== 768) {
        throw new Error(
            "Embedding must contain exactly 768 dimensions"
        );
    }


    if (!mongoose.Types.ObjectId.isValid(userId)) {
        throw new Error("Invalid user id");
    }

    const userObjectId =
        new mongoose.Types.ObjectId(userId);

    // `$vectorSearch.filter` uses MongoDB query-style operators.
    // This is DIFFERENT from the Atlas Search equals syntax used by
    // `$search` in buildLexicalFilters().
    const vectorFilterClauses: Record<string, unknown>[] = [
        // Semantic search must always be restricted to the authenticated user's content.
        {
            userId: userObjectId
        }

    ];

    // Exact content-type eligibility filter.
    if (filters?.type) {

        vectorFilterClauses.push({
            type: filters.type
        });

    }



    // Multiple requested tags are treated as OR.
    if (filters?.tags && filters.tags.length > 0) {

        vectorFilterClauses.push({
            tagTitles: {
                $in: filters.tags
            }
        });

    }

    // Turn the individual eligibility rule into one MongoDB filter expression.
    // `$vectorSearch.filter` performs this filtering as part of vector retrieval.
    const vectorFilter = {
        $and: vectorFilterClauses
    };


    const results = await contentModel.aggregate([

        {
            /*$vectorSearch is the vector retrieval stage.
            MongoDB uses the configured vector index,
            whose indexing method is HNSW.*/

            $vectorSearch: {

                /*We must match the name of the vector index configured in MongoDB Atlas.
                */

                index: "brainzen_vector_index",

                /*The field containing each stored BrainZen document embedding.
                */

                path: "embedding",


                /*The embedding representing the user's search query.*/
                queryVector: embedding,


                numCandidates: numCandidates,


                // Number of semantic candidates returned from this retrieval stage.
                limit: limit,



                /*Pre-filter the vector search.
                Only vectors belonging to the current
                user are eligible.*/
                filter: vectorFilter
            }
        },
        {
            $project: {
                _id: 1,
                link: 1,
                type: 1,
                title: 1,
                description: 1,
                tags: 1,
                tagTitles: 1,
                createdAt: 1,

                semanticScore: {
                    $meta: "vectorSearchScore"
                }
            }
        },

        // Filter weak semantic candidates before they enter RRF.
        buildSemanticScoreMatchStage(semanticScoreThreshold)

    ])
        .option({
            maxTimeMS:
                SEARCH_MAX_TIME_MS
        });



    return results;
}



export {
    searchLexically,
    searchSemantically,
    type SearchFilters
};