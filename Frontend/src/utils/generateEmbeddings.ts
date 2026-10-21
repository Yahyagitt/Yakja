
import {
    pipeline,
    type FeatureExtractionPipeline,
} from "@huggingface/transformers";

let extractor: Promise<FeatureExtractionPipeline> | null = null;

async function getExtractor(): Promise<FeatureExtractionPipeline> {
    if (!extractor) {
        extractor = pipeline(
            "feature-extraction",
            "Xenova/all-mpnet-base-v2",
        );
    }

    try {
        return await extractor;
    } catch (error: unknown) {
        // Allow another attempt if model initialisation fails.
        extractor = null;
        throw error;
    }
}

async function generateEmbedding(text: string): Promise<number[]> {
    const model = await getExtractor();

    const output = await model(text, {
        pooling: "mean",
        normalize: true,
    });

    const firstEmbedding = output.tolist()[0];

    if (
        !Array.isArray(firstEmbedding) ||
        !firstEmbedding.every((value) => typeof value === "number")
    ) {
        throw new Error(
            "The embedding model did not return a valid embedding.",
        );
    }

    return firstEmbedding as number[];
}

export { generateEmbedding };
