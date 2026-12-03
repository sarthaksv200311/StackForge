import OpenAI from 'openai';

const openai = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.AI_API_KEY,
  // Fail fast instead of hanging for the SDK default (10 min x 3 attempts)
  timeout: 120_000,
  maxRetries: 1,
});

// Model name comes from .env (AI_MODEL); falls back to OpenRouter's free router
export const AI_MODEL = process.env.AI_MODEL || "openrouter/free";

export default openai
