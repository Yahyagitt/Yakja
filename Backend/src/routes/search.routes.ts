import express from "express";
import searchController from "../controllers/search.controller.js";
import {
    createRateLimiter
}from '../middlewares/rateLimit.middleware.js'
import {
    createConcurrencyLimiter
}from '../middlewares/concurrencyLimit.middleware.js'


const searchContentRateLimiter = createRateLimiter({
    windowMs: 60000,
    max: 30
})

const searchConcurrencyLimiter =
    createConcurrencyLimiter({
        maxConcurrent: 3,
        maxQueue: 10
    });

const router = express.Router();


router.post(
    "/search",
    searchContentRateLimiter,
    searchConcurrencyLimiter,
    searchController.searchContent
);


export default router;