import type {
    Request,
    Response,
    NextFunction
} from "express"

type RateLimitOptions = {
    windowMs: number,
    max: number,
    keyGenerator?: (req: Request) => string
}

type RateLimitStore = {
    count: number,
    windowStart: number
}


//closure backpack generation
// use when you want to have new inital generation(Map) each time and then you would want to use that new generated object/var/map persistently
function createRateLimiter(
    options: RateLimitOptions
){
    const {
        windowMs,
        max,
        keyGenerator = defaultKeyGenerator
    } = options;

    if(!Number.isFinite(windowMs) || windowMs <= 0)
    {
        //stops the application immediately and report a bug or critical failure when something happens that should never happen according to your code's rules.
        //It is a Developer Guardrail
        throw new Error("WindowMs must be a positive finite number")
    }
    if(!Number.isFinite(max) || max <= 0)
    {
        throw new Error("Max must be positive finite number")
    }

    //function scoped map so that every endpoint create,update,delete can have its own Map as long as server is listening
    const rateLimitStore = new Map<string, RateLimitStore>()

    function getCurrentRecord(
        key: string,
        now: number
    ){
        const existingRecord = rateLimitStore.get(key)

        if(!existingRecord){
            const newRecord: RateLimitStore = {
                count: 0,
                windowStart: now
            }

            rateLimitStore.set(
                key,
                newRecord
            )
            return newRecord
        }

        if(now - existingRecord.windowStart
            >= windowMs
        ){
            const newRecord: RateLimitStore = {
                count: 0,
                windowStart: now
            }

            rateLimitStore.set(
                key,
                newRecord
            )

            return newRecord
        }

        return existingRecord
    }

    //closure that uses these previous backpack setup
    return function rateLimiter(
        req: Request,
        res: Response,
        next: NextFunction
    ){
        const now = Date.now()

        const key = keyGenerator(req)

        const record = getCurrentRecord(
            key,
            now
        )

        if( record.count >= max)
        {
            const retryAfterSeconds = 
                Math.ceil(
                    (record.windowStart + windowMs
                    - now)
                    /1000
                )
            res.setHeader(
                "Retry-After",//must use it as it is if you want standard web clients, browsers, and API tools to automatically recognize it and know how long they need to wait before trying your server again.
                retryAfterSeconds
            )
            res.setHeader(
                "X-RateLimit-Limit",
                max
            )
            res.setHeader(
                "X-RateLimit-Remaining",
                0
            )
            return res.status(429).json({
                message:
                    "Too many requests. Please try again later"
            })
        }

        record.count += 1

        res.setHeader(
            "X-RateLimit-Limit",
            max
        )
        
        res.setHeader(
            "X-rateLimit-Remaining",
            Math.max(0, max-record.count)
        )

        return next();
    }
}

function defaultKeyGenerator(
    req: Request
): string {
    if(typeof req.userId === "string" &&
        req.userId.length > 0
    ){
        return `user: ${req.userId}`
    }
    return `ip: ${req.ip ?? "unknown"}`
    //req.ip were undefined and you tried to template it without a fallback, you might end up storing keys like ip:undefined for every unauthenticated user who visits from a weird proxy. That would lump every single one of those users into the exact same giant bucket, causing them to accidentally block each other! Using "unknown" or handling it gracefully prevents weird sharing bugs.
}

export {
    createRateLimiter
}

/*

just take care of 
windowMs, windowStart and now together.
record with count and max together.
key userId and ip together.
MOST importantly creating a new Map when calling it once and reusing the new map by inner function(closure) is important persistent trick when we have to create variables/records/map across different
endpoints or places

*/