import type {
    Request,
    Response
} from "express";

import searchValidation from "../validations/search.validation.js";

import {
    searchLexically,
    searchSemantically
} from "../utils/search.utils.js";

import { hybridSearch } from "../utils/hybridSearch.utils.js";

import type { SearchFilters } from "../utils/search.utils.js";
import { getSemanticScoreThreshold } from "../utils/searchQuery.utils.js";
import mongoose from "mongoose";



const DEFAULT_FINAL_LIMIT = 10;
const MIN_CANDIDATE_LIMIT = 20;
const CANDIDATE_MULTIPLIER = 2;
const ANN_CANDIDATE_MULTIPLIER = 20;

async function searchContent(
    req: Request,
    res: Response
) {

    try {

        const parsedData =
            searchValidation.safeParse(req.body);


        if (!parsedData.success) {

            return res.status(400).json({
                message: "Invalid search input"
            });

        }


        const {
            query,
            embedding,
            filters,
            limit
        } = parsedData.data;



        if (!req.userId) {

            return res.status(401).json({
                message: "Unauthorized"
            });

        }


        if (typeof req.userId !== "string" ||
            !mongoose.Types.ObjectId.isValid(
                req.userId
            )
        ) {

            return res.status(401).json({
                message: "Unauthorized"
            });

        }

        const userId = req.userId;

        /// Decide the FINAL number of results FIRST.
        // If the client doesn't provide `limit`,
        // use the backend default.
        const finalLimit = limit ?? DEFAULT_FINAL_LIMIT;

        // Build the candidate pool from the final result requirement.
        const candidateLimit = Math.max(
            MIN_CANDIDATE_LIMIT,
            finalLimit * CANDIDATE_MULTIPLIER
        );


        // candidateLimit = 100
        //     ↓
        // numCandidates = 2000
        // MongoDB recommends this 20× relationship
        const semanticNumCandidates =
            candidateLimit * ANN_CANDIDATE_MULTIPLIER;

        // Select the semantic acceptance threshold based on the number
        // of meaningful terms in the query.
        // Short queries use a more selective threshold (0.66).
        // Longer queries retain the existing provisional threshold (0.63).
        // This affects semantic retrieval only; lexical retrieval is independent.
        const semanticScoreThreshold =
            getSemanticScoreThreshold(query);


        const [lexicalResult, semanticResult] = await Promise.allSettled([
            // We do NOT pass the final user `limit` as the retrieval limit here. so limit -> undefined.
            //The final `limit` will be applied AFTER hybrid ranking.
            searchLexically(
                query,
                userId,

                // Candidate pool for lexical retrieval.
                candidateLimit,

                filters as SearchFilters
            ),


            //so candidateLimit is no of max candidates the semantic search system can retrieve whereas semanticNumCandidates is the max no of neighbours or vector nodes it can explore and once explored the candidateLimit is applied to return the top no of candidates returned to hybridsearch
            searchSemantically(
                embedding,
                userId,
                // Candidate pool for semantic retrieval.
                candidateLimit,
                // ANN exploration breadth.
                semanticNumCandidates,
                filters as SearchFilters,
                semanticScoreThreshold
            )

        ]);

        // ==========================================

        // Extract whichever retrieval results actually succeeded. If a retrieval failed, we intentionally do NOT send its internal error to the client. The failure itself is kept inside the server boundary.
        const lexicalSucceeded =
            lexicalResult.status === "fulfilled";

        const semanticSucceeded =
            semanticResult.status === "fulfilled";


        const lexicalResultsInclusion =
            lexicalSucceeded
                ? lexicalResult.value
                : [];


        const semanticResultsInclusion =
            semanticSucceeded
                ? semanticResult.value
                : [];


        if (
            !lexicalSucceeded &&
            !semanticSucceeded
        ) {

            return res.status(500).json({
                message: "Search failed"
            });

        }


        let searchMode:
            "hybrid" |
            "lexical" |
            "semantic";


        if (
            lexicalSucceeded &&
            semanticSucceeded
        ) {

            searchMode = "hybrid";

        } else if (lexicalSucceeded) {

            searchMode = "lexical";

        } else {

            searchMode = "semantic";

        }

        const hybridResults =
            hybridSearch(
                lexicalResultsInclusion,
                semanticResultsInclusion
            );

        // The default limit is kept small enough for a normal search response.
        const finalResults = hybridResults.slice(0, finalLimit);


        return res.status(200).json({

            message:
                searchMode === "hybrid"
                    ? "Search completed successfully"
                    : "Search completed with partial retrieval",

            searchMode,

            results: finalResults

        });


    } catch {

        return res.status(500).json({
            message: "Search failed"
        });

    }
}



export default {
    searchContent
};