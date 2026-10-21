import express from "express"
import authMiddleware from "./middlewares/auth.middleware.js";
import linksRouter from './routes/links.routes.js'
import contentRouter from './routes/content.routes.js'
import searchRouter from "./routes/search.routes.js";
import { clerkMiddleware } from '@clerk/express'
import resolveAppUserMiddleware from "./middlewares/resolveAppUser.middleware.js";
import reminderRouter from "./routes/reminder.routes.js";
import reminderEmailRouter from "./routes/reminderEmail.routes.js";


const app = express()

const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173"


app.use(reminderEmailRouter);

// Clerk middleware reads authentication information before
// the remaining middleware and routes process the request.
app.use(
   clerkMiddleware({
      authorizedParties: [//specifies the frontend origins accepted for this purpose
         frontendOrigin
      ]
   })
)


// Allow the frontend to send authenticated cross-origin requests.
app.use((req, res, next) => {
   res.header("Access-Control-Allow-Origin", frontendOrigin)
   res.header("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS")
   res.header("Access-Control-Allow-Headers", "Content-Type, Authorization")
   res.header("Access-Control-Allow-Credentials", "true")

   if (req.method === "OPTIONS") {
      res.sendStatus(204)
      return
   }

   next()
})


app.use(express.json())



app.use(
  "/api/v1",
  authMiddleware,
  resolveAppUserMiddleware
);


app.use("/api/v1", contentRouter);//create//delete//get

app.use("/api/v1", linksRouter);//create//delete

app.use("/api/v1", searchRouter);

// Step 7: Reminder routes use the same authenticated user pipeline.
app.use("/api/v1", reminderRouter);

export default app


/*
Authenticated application request:

Clerk middleware
      ↓
authMiddleware
      ↓
resolveAppUserMiddleware
      ↓
content / links / search / reminder routes

The internal email-worker route is mounted before Clerk middleware
and authenticates itself with CRON_SECRET.
*/