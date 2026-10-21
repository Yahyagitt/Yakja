import { z } from "zod";
import { contentTypes } from "../config/contentTypes.config.js";

const searchValidation = z.object({

    query: z
        .string()
        .trim()
        .min(1)
        .max(500),


    embedding: z
        .array(z
                .number()
                .refine(
                    Number.isFinite,
                    {
                        message:
                            "Embedding values must be finite numbers"
                    }
                )
        )
        .length(768),


    filters: z.object({

        type: z
            .string()
            .trim()
            .toLowerCase()
            .pipe(z.enum(contentTypes))
            .optional(),

        tags: z
            .array(
                z
                    .string()
                    .trim()
                    .toLowerCase()
                    .min(1)
                    .max(50)
            )
            .max(20)
            .transform(tags => [...new Set(tags)])
            .optional()

    }).optional(),


    limit: z
        .number()
        .int()
        .min(1)
        .max(50)
        .optional()
});


export default searchValidation;