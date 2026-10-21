import "dotenv/config"

import app from "./app.js"

import {
    connectDB
} from "./db/db.js"

// dotenv.config() wrong this should be called before app is imported as JavaScript, import statements are always processed before regular code. App loads too early then this file imports app.js before it executes the dotenv.config() line further down. Clerk immediately looks for process.env.CLERK_SECRET_KEY the exact moment app.js is imported. Due to not being able to find the dotenv.config() before importing app clerk will throw an error

async function startServer(): Promise<void> {
    try {
        await connectDB();

        const port = Number(process.env.PORT) || 3000;

        app.listen(port, () => {
            console.log(`Server running on port ${port}`);
        });
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
}

startServer();