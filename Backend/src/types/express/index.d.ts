declare global { 
    namespace Express { 
        interface Request { 
            userId?: string,
            clerkUserId?: string
        } 
    } 
}

export {}