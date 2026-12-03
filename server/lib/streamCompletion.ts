import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import openai, { AI_MODEL } from "../configs/openai.js";

// Abort if the model sends nothing at all for this long (slow models keep streaming tokens,
// so total time is not limited - only silence is)
const IDLE_TIMEOUT_MS = 90_000;

// Streams a chat completion and returns the full text. Used for code generation, where a
// non-streaming request can't finish inside a fixed timeout on slow free models.
// `signal` is the user's stop signal; aborting it cancels the request.
export const streamCompletion = async (
  messages: ChatCompletionMessageParam[],
  signal: AbortSignal,
) => {
  const controller = new AbortController();
  const onUserAbort = () => controller.abort();
  signal.addEventListener("abort", onUserAbort, { once: true });

  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let idledOut = false;
  const resetIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idledOut = true;
      controller.abort();
    }, IDLE_TIMEOUT_MS);
  };

  try {
    resetIdle();
    // maxRetries 0: a retry would restart a multi-minute generation from scratch
    const stream = await openai.chat.completions.create(
      { model: AI_MODEL, messages, stream: true },
      { signal: controller.signal, maxRetries: 0 },
    );

    let content = "";
    let finishReason: string | null = null;
    for await (const chunk of stream) {
      resetIdle();
      const choice = chunk.choices[0];
      if (choice?.delta?.content) content += choice.delta.content;
      if (choice?.finish_reason) finishReason = choice.finish_reason;
    }
    return { content, finishReason };
  } catch (error) {
    if (idledOut) {
      throw new Error(
        `The model stopped responding for ${IDLE_TIMEOUT_MS / 1000}s`,
      );
    }
    throw error;
  } finally {
    clearTimeout(idleTimer);
    signal.removeEventListener("abort", onUserAbort);
  }
};
