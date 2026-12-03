/// <reference path="./types/express.d.ts" />
import "dotenv/config";
import express, { Request, Response } from 'express';
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";
import userRouter from "./routes/userRoutes.js";
import projectRouter from "./routes/projectRoutes.js";
import { createLogger, requestLogger } from "./lib/logger.js";
import { stripeWebhook } from "./controllers/stripeWebhook.js";
import prisma from "./lib/prisma.js";

const log = createLogger("server");
const app = express();

// Log every request (placed first so auth-handler requests are logged too)
app.use(requestLogger);

const corsOptions = {
    origin: process.env.TRUSTED_ORIGINS?.split(",").map((o) => o.trim()) || [],
    credentials: true,
}

// CORS must come before the auth handler
app.use(cors(corsOptions));
app.post('/api/stripe', express.raw({type: 'application/json'}), stripeWebhook)

app.all('/api/auth/{*any}', toNodeHandler(auth));

app.use(express.json({limit: '50mb'}))

// Middleware (json parser must come after the better-auth handler)
app.use(express.json());

const port = process.env.PORT || 3000;

app.get('/', (req: Request, res: Response) => {
    res.send('Server is Live!');
});

app.use('/api/user', userRouter)
app.use('/api/project', projectRouter)

// Last-resort error handler: log anything that slipped past controllers
app.use((err: any, req: Request, res: Response, _next: express.NextFunction) => {
    log.error(`Unhandled error on ${req.method} ${req.originalUrl}`, err);
    if (!res.headersSent) {
        res.status(500).json({ message: err?.message || "Internal Server Error" });
    }
});

process.on("unhandledRejection", (reason) => {
    log.error("Unhandled promise rejection", reason);
});
process.on("uncaughtException", (error) => {
    log.error("Uncaught exception", error);
});

// Vercel runs this file as a serverless function (via api/index.ts): it imports `app` and handles
// requests itself, so there is no long-lived process to listen on a port or to reset on startup
// (a cold start there must NOT mark generations running on other instances as FAILED).
if (!process.env.VERCEL) {
// Generations only live in this process's memory, so after a restart nothing can still be
// running: mark leftover GENERATING projects as FAILED so the UI doesn't poll them forever.
prisma.websiteProject
    .updateMany({
        where: { generationStatus: "GENERATING" },
        data: { generationStatus: "FAILED" },
    })
    .then((result) => {
        if (result.count > 0) {
            log.warn(`Marked ${result.count} interrupted generation(s) as FAILED on startup`);
        }
    })
    .catch((error) => log.error("Failed to reset interrupted generations", error));

app.listen(port, () => {
    log.info(`Server is running at http://localhost:${port}`, {
        env: process.env.NODE_ENV || "development",
        trustedOrigins: corsOptions.origin,
    });
});
}

export default app;
