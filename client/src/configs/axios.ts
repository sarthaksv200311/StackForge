import axios from 'axios'
import { createLogger, describeError } from '@/lib/logger'

const log = createLogger('api')

const api = axios.create({
    baseURL: import.meta.env.VITE_BASEURL || 'http://localhost:3000',
    withCredentials: true
})

// Track request start time so we can log durations
const startTimes = new WeakMap<object, number>()

api.interceptors.request.use((config) => {
    startTimes.set(config, Date.now())
    log.debug(`--> ${config.method?.toUpperCase()} ${config.url}`, {
        // log only the *keys* of the body, never the values (prompts/code can be huge or private)
        bodyKeys: config.data && typeof config.data === 'object' ? Object.keys(config.data) : undefined,
    })
    return config
})

api.interceptors.response.use(
    (response) => {
        const ms = Date.now() - (startTimes.get(response.config) ?? Date.now())
        log.info(
            `<-- ${response.config.method?.toUpperCase()} ${response.config.url} ${response.status} (${ms}ms)`
        )
        return response
    },
    (error) => {
        const ms = Date.now() - (startTimes.get(error?.config ?? {}) ?? Date.now())
        log.error(
            error?.response
                ? `<-- ${error.config?.method?.toUpperCase()} ${error.config?.url} ${error.response.status} (${ms}ms)`
                : `Request failed with no response (network/CORS/server down?)`,
            describeError(error)
        )
        return Promise.reject(error)
    }
)

export default api
