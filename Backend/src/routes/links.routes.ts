import express from 'express'
import shareController from '../controllers/links.controller.js'
import {
    createRateLimiter
} from "../middlewares/rateLimit.middleware.js";


const createShareRateLimiter = createRateLimiter({
    windowMs: 60000,
    max: 20
})

const deleteShareRateLimiter = createRateLimiter({
    windowMs: 60000,
    max: 20
})

const getShareRateLimiter = createRateLimiter({
    windowMs: 60000,
    max: 60
})

const listSharesRateLimiter = createRateLimiter({
    windowMs: 60000,
    max: 60,
});


const router = express.Router()
// const publicShareRouter = express.Router()

router.post('/share', createShareRateLimiter, shareController.createShare)

router.get('/share', listSharesRateLimiter, shareController.listShares);

router.get("/share/:shareId", getShareRateLimiter, shareController.getSharedData)

router.delete('/share/:shareId', deleteShareRateLimiter, shareController.deleteSharedData)

export default router