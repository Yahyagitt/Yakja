/*
    activeRequests → currently executing
    queue          → waiting requests
    maxConcurrent  → execution slots
    maxQueue       → maximum waiting requests
*/

import type {
    NextFunction,
    Request,
    Response
} from 'express'


//This describes how we configure the throttle.
type concurrencyLimitOptions = {
    maxConcurrent: number,
    maxQueue: number
}

//This describes one waiting request.
/*
queue item
   │
   └── start()
          ↓
      next()
          ↓
   search controller
*/
type QueueItem = {
    start: () => void,//"When this request finally gets a slot, start it."
    cancelled: boolean
}


//backpack function
function createConcurrencyLimiter(
    options: concurrencyLimitOptions
)
{
    const {
        maxConcurrent,
        maxQueue
    } = options;

    if(!Number.isInteger(maxConcurrent) || maxConcurrent <= 0)
    {
        throw new Error(
            "maxConcurrent must be a postivie Integer"
        )
    }
    if(!Number.isInteger(maxQueue) || maxQueue < 0)
    {
        throw new Error(
            "maxQueue must be a non-negative integer"
        )
    }


    let activeRequests = 0;

    //array holding all the waiting requests
    //This is a FIFO queue: initially queue = []
    const queue: QueueItem[] = [];

    //It asks: "A slot just became available. Is anyone waiting?". Basically takes the waiting requests and starts(runs) them if there is a vacant slot
    function startNext() {
        while(
            activeRequests < maxConcurrent && 
            queue.length > 0//Someone must actually be waiting.
        ){
            const queueItem = queue.shift();//removes and returns the very first item from the front of the array (index 0).
            
            //shift() can return: QueueItem | undefined
            // acts as a TypeScript type guard. It satisfies the TypeScript compiler by proving: "Hey, if queueItem is undefined, we safely exit the function right here so we don't try to read .cancelled or .start() on a non-existent object."
            //Without that check, TypeScript would throw a type error complaining that you are trying to use a property on an object that could potentially be undefined
            if(!queueItem){
                return
            }

            //queue = [D, E, F] and D disconnected. Its state is: D.cancelled = true. So we move to E.
            if(queueItem.cancelled){
                continue
            }

            //queue is not empty and cancelled = false that means the request is taken out from the queue and we are going to start it. So active requests = +1
            activeRequests += 1

            //This calls the function we stored earlier. Eventually that executes: next();
            //So D leaves the queue and enters the next Express middleware. 
            queueItem.start()
        }
    }

    //This function is called when a running request has finished.
    function release(){
        //Decrease active count
        activeRequests = Math.max(
            0,
            activeRequests - 1
        )

        //Fill the newly available slot
        startNext();
    }

    return function concurrencyLimiter(
        req: Request,
        res: Response,
        next: NextFunction
    ){

        /*
            Remember we attach both:
            finish
            close
            events.

            attaching an event means plugging a listener function into an object so it waits for a specific notification to happen.

            We use Express's .once() method built into the response object (res).

            res.once("finish", releaseOnce);
            res.once("close", releaseOnce);
            Here, we are literally plugging our releaseOnce function into the response (res) object, telling it: "Listen for the 'finish' event, and listen for the 'close' event. The moment either of those happens, run releaseOnce()."


            Potentially, we don't want:
            finish → release
            close  → release again

            !!So every request gets its own flag:
            released = false

            After releasing:
            released = true
        
        */
        let released = false
        //"Has this request actually received a throttle slot?"
        //Because there are two states: waiting(A waiting request has not occupied a slot.) running(A running request has occupied one.)
        // To sum up its a flag that shows a req is running or waiting, admitted -> true(running), false(waiting)
        let admitted = false
        //For a request that enters the queue, this variable points to its queue item.
        let queuedItem: QueueItem | undefined

        //This is a small wrapper around release().
        function releaseOnce(){

            //if it is already released(it should be true) or if it didnt even get admitted(its in the waiting queue) then we dont have to do anything.
            //Two reasons to do nothing. Already released,  Never admitted
            if(released ||
                !admitted
            ){
                return
            }

            //if it is not released or if it is admitted first set the release flag to true as if the second lifecycle comes(the complete flow from req to res) it returns and the second release is ignored

            released = true

            release();

        }

        //"This request has been given a slot. Now actually allow it into the rest of Express."
        function startRequest(){
             //A request that has already been released shouldn't somehow be started afterward.This is another defensive check around the lifecycle.
            if(released){
                return
            }

            //This is what allows releaseOnce() to later decrement the active counter.
            admitted = true

            //"When the response finishes, release this concurrency slot."
            res.once(
                'finish',
                releaseOnce
            )

            //This handles the response being closed before normal completion.
            res.once(
                'close',
                releaseOnce
            )  

            next();
        }

        //Case1 - Initial requests (maxConcurrent) go here and then directly go to next();
        if(
            activeRequests < maxConcurrent
        ){
            activeRequests += 1
            startRequest();
            return
        }

        //Case2 - All slots are occupied i.e, maxQueue has been reached send the res in header for retry and concurrency limit and active requests
        if(
            queue.length >= maxQueue
        ){
            res.setHeader(
                "Retry-After",
                "1"
            )

            res.setHeader(
                "X-Concurrency-Limit",
                maxConcurrent
            )

            res.setHeader(
                "X-Concurrency-Active",
                activeRequests
            )

            return res.status(429).json({
                message:
                    "Too many requests are currently being processed. Please try again shortly."
            });
        }

        //Case3 - no execution slot is available(activeRequests = maxConcurrent) and queue is not full, put the remaining requests in queue
        queuedItem = {
            cancelled: false,
            start: startRequest
        }

            //put in waiting queue
        queue.push(queuedItem)

            //if the client disconnects while waiting dont calculate the search for it.
        res.once(
            "close",
            () => {
                if(!admitted && queuedItem)
                {
                    queuedItem.cancelled = true
                }
            }
        );

        res.setHeader(
            "X-Concurrency-Limit",
            maxConcurrent
        );

        res.setHeader(
            "X-Concurrency-Active",
            activeRequests
        );

        //This is extremely important because this request is waiting for a slot.
        /*
        Where control goes: Control returns back to Express's internal engine (the Node.js Event Loop).
        What Express does: Express simply pops that function off the call stack and stops processing this request for now. The request sits in memory waiting, and no downstream middleware or controllers run.
        */
        return;

    }

}

export {
    createConcurrencyLimiter
}


/*
    Variables to understand

    activeRequests
→ how many are currently executing

queue
→ which requests are waiting

admitted
→ whether this particular request got a slot

released
→ whether this particular request already returned its slot

    COMPLETE FLOW:
SLOT AVAILABLE
    ↓
activeRequests++
    ↓
next()
    ↓
controller
    ↓
response finishes
    ↓
release()
    ↓
activeRequests--
    ↓
startNext()
    ↓
next queued request
*/