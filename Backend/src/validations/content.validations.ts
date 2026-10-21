import {z} from 'zod'
import { contentTypes } from '../config/contentTypes.config.js'


export const contentValidation = z.object({
    link: z.url(),
    type: z.string().trim().toLowerCase().pipe(z.enum(contentTypes)),
    title: z.string().trim().toLowerCase().min(1).max(100),
    tags: z.array(z.string().trim().toLowerCase()).default([]),
    description: z
    .string()
    .trim()
    .transform(value => value || undefined)//An empty string is falsy. so essentially For A || B: if A is truthy → result A if A is falsy  → result B
    .optional(),// if not provided returns undefined
    embedding: z.array(z.number()).length(768)
})

export const updateContentValidation = z.object({
    link: z.url().optional(),

    type: z.string().trim().toLowerCase().pipe(z.enum(contentTypes)).optional(),

    title: z.string().trim().toLowerCase().min(1).max(100).optional(),

    description: z
        .string()
        .trim()
        // .transform(value => value || undefined)
        .optional(),

    tags: z.array(
        z.string().trim().toLowerCase()
    ).optional(),

    embedding: z.array(z.number()).length(768).optional(),

    version: z.number().int().positive()
});

// export default contentValidation