const SEARCHABLE_FIELDS = ["title", "description", "tagTitles"] as const;

// Common English function words and question framing terms are poor lexical
// signals on their own. Semantic retrieval still receives the full query.
const ENGLISH_STOP_WORDS = new Set([
    "a", "about", "above", "after", "again", "against", "all", "am",
    "an", "and", "any", "are", "as", "at", "be", "because", "been",
    "before", "being", "below", "between", "both", "but", "by", "can",
    "could", "did", "do", "does", "doing", "down", "during", "each",
    "few", "for", "from", "further", "had", "has", "have", "having",
    "he", "her", "here", "hers", "herself", "him", "himself", "his",
    "how", "i", "if", "in", "into", "is", "it", "its", "itself",
    "just", "me", "more", "most", "my", "myself",
    "now", "of", "off", "on", "once", "only", "or", "our", "ours",
    "ourselves", "out", "over", "own", "other", "others", "another",
    "she", "should", "so", "some", "such", "than", "that", "the",
    "their", "theirs", "them", "themselves", "then", "there", "these",
    "they", "this", "those", "through", "to", "too", "under", "until",
    "up", "very", "was", "we", "were", "what", "when", "where",
    "which", "while", "who", "whom", "why", "will", "with", "would",
    "you", "your", "yours", "yourself", "yourselves", "also", "even",
    "one", "use", "used", "using"
]);

const MIN_TERMS_FOR_OVERLAP_QUERY = 3;
const MINIMUM_LEXICAL_MATCH_TERMS = 2;
const LEXICAL_MINIMUM_MATCH_RATIO = 0.25;

// Default threshold for queries with three or more meaningful terms.
// These values are provisional and should remain covered by regression tests.
export const MIN_SEMANTIC_SCORE = 0.63;
export const SHORT_QUERY_MIN_SEMANTIC_SCORE = 0.66;

type LexicalTextClause = {
    text: {
        query: string;
        path: string[];
    };
};

type LexicalCompoundClause = {
    compound: {
        should: LexicalTextClause[];
        minimumShouldMatch: number;
    };
};

export type LexicalTextQuery =
    | LexicalTextClause
    | LexicalCompoundClause;

/**
 * Extract unique, meaningful lexical terms while retaining technical words.
 * Hyphenated phrases are split into searchable terms.
 */
export function extractLexicalTerms(query: string): string[] {
    const tokens =
        query.toLocaleLowerCase().match(/[a-z0-9]+/g) ?? [];

    const terms: string[] = [];
    const seen = new Set<string>();

    for (const token of tokens) {
        if (
            ENGLISH_STOP_WORDS.has(token) ||
            seen.has(token)
        ) {
            continue;
        }

        seen.add(token);
        terms.push(token);
    }

    return terms;
}

/**
 * Short queries are more ambiguous in vector space.
 * Use the more selective threshold for queries with one or two
 * meaningful terms, and preserve the default for longer queries.
 */
export function getSemanticScoreThreshold(query: string): number {
    const meaningfulTermCount =
        extractLexicalTerms(query).length;

    return meaningfulTermCount <= 2
        ? SHORT_QUERY_MIN_SEMANTIC_SCORE
        : MIN_SEMANTIC_SCORE;
}

/**
 * Build a lexical query independently from the semantic query.
 *
 * - One-term searches retain direct text matching.
 * - Two-term searches require both meaningful terms.
 * - Longer queries require overlap across multiple meaningful terms.
 * - Queries containing only low-information words skip lexical retrieval.
 */
export function buildLexicalTextQuery(
    query: string
): LexicalTextQuery | null {
    const terms = extractLexicalTerms(query);

    if (terms.length === 0) {
        return null;
    }

    // Preserve exact keyword and tag-only searches.
    if (terms.length === 1) {
        const firstTerm = terms[0];

        // Protect against an undefined array element under strict TypeScript settings.
        if (firstTerm === undefined) {
            return null;
        }

        return {
            text: {
                query: firstTerm,
                path: [...SEARCHABLE_FIELDS]
            }
        };
    }

    // For two terms, both must match.
    // For longer questions, require at least two and gradually
    // increase the number of matching terms as the query grows.
    const minimumShouldMatch = terms.length === 2
        ? 2
        : Math.min(
            terms.length,
            Math.max(
                MINIMUM_LEXICAL_MATCH_TERMS,
                Math.ceil(
                    terms.length * LEXICAL_MINIMUM_MATCH_RATIO
                )
            )
        );

    return {
        compound: {
            should: terms.map((term) => ({
                text: {
                    query: term,
                    path: [...SEARCHABLE_FIELDS]
                }
            })),
            minimumShouldMatch
        }
    };
}

/**
 * Filter semantic candidates after projecting the Atlas vector score.
 */
export function buildSemanticScoreMatchStage(
    minimumScore = MIN_SEMANTIC_SCORE
) {
    return {
        $match: {
            semanticScore: {
                $gte: minimumScore
            }
        }
    };
}