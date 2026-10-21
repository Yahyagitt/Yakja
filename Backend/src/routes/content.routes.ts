import express from 'express'
import contentController from '../controllers/content.controller.js'
import {
    createRateLimiter
} from '../middlewares/rateLimit.middleware.js'


const createContentRateLimiter = createRateLimiter({
    windowMs: 60000,
    max: 10
})

const updateContentRateLimiter = createRateLimiter({
    windowMs: 60000,
    max: 20
})

const deleteContentRateLimiter = createRateLimiter({
    windowMs: 60000,
    max: 10
})

const getContentRateLimiter = createRateLimiter({
    windowMs: 60000,
    max: 60
})

const getSpecificContentRateLimiter =
    createRateLimiter({
        windowMs: 60_000,
        max: 60
});


const router = express.Router();

router.post('/content', createContentRateLimiter, contentController.createContent)
router.get('/get-content', getContentRateLimiter, contentController.getContent)
router.get("/content/:id", getSpecificContentRateLimiter, contentController.getContentById);
router.patch('/content/:id', updateContentRateLimiter, contentController.updateContent)
router.delete('/delete-content/:id', deleteContentRateLimiter, contentController.deleteContent)


export default router