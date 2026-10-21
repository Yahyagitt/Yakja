import mongoose from "mongoose";
import { contentTypes } from "../config/contentTypes.config.js";

const contentSchema = new mongoose.Schema({

    link: {
        type: String,
        required: true
    },


    type: {
        type: String,
        enum: contentTypes,
        required: true
    },


    title: {
        type: String,
        // unique: true, unique: true applies to the entire MongoDB collection, not just to one user's documents.
        lowercase: true,
        trim: true,
        required: true
    },


    tags: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "tags"//collection
    }],


    tagTitles: {
        type: [String],
        default: []
    },


    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "users",//collection
        required: true
    },


    description: {
        type: String
    },


    embedding: {
        type: [Number],
        select: false
    },


    version: {
        type: Number,
        required: true,
        default: 1
    }
},
    {
        // Persist creation/update dates for reliable sorting and saved-date labels.
        timestamps: true,
    })


contentSchema.index(
    { userId: 1, link: 1, type: 1 },
    {
        unique: true,
        // Give the index a stable name so duplicate-key errors can be identified reliably.
        name:
            "brainzen_content_user_link_type_unique"
    }
)


contentSchema.index(
    { userId: 1, createdAt: -1, _id: -1 },
    {
        name: "brainzen_content_user_created_at_desc"
    }
)


const contentModel = mongoose.model("content", contentSchema)
export default contentModel