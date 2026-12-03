import { Request, Response, NextFunction } from "express"
import { auth } from "../lib/auth.js"
import { fromNodeHeaders } from "better-auth/node"
import { createLogger } from "../lib/logger.js"

const log = createLogger("auth")

export const protect = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers)
        })

        if (!session || !session?.user) {
            log.warn(`No valid session for ${req.method} ${req.originalUrl}`, {
                hasCookie: Boolean(req.headers.cookie),
            })
            return res.status(401).json({message: "Unauthorized User"})
        }

        req.userId = session.user.id
        log.debug(`Session ok for ${req.method} ${req.originalUrl}`, { userId: req.userId })

        next()
    } catch (error: any) {
        log.error(`Session lookup failed for ${req.method} ${req.originalUrl}`, error)
        res.status(401).json({message: error.code || error.message})
    }
}
