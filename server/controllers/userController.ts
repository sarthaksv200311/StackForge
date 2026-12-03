import { Request, Response } from "express";
import prisma from "../lib/prisma.js";
import openai, { AI_MODEL } from "../configs/openai.js";
import { ENHANCE_CREATE_PROMPT, GENERATE_PROMPT } from "../configs/prompts.js";
import { createLogger } from "../lib/logger.js";
import Stripe from "stripe";
import { endGeneration, startGeneration } from "../lib/generationRegistry.js";
import { streamCompletion } from "../lib/streamCompletion.js";
import { keepAlive } from "../lib/keepAlive.js";

const log = createLogger("userController");

//Get User Credits
export const getUserCredits = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      log.warn("getUserCredits: missing userId on request");
      return res.status(401).json({ message: "Unauthorised" });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      log.warn("getUserCredits: user not found", { userId });
      return res.status(404).json({
        message: "User not found",
      });
    }

    log.debug("getUserCredits: ok", { userId, credits: user.credits });
    res.json({ credits: user.credits });
  } catch (error: any) {
    log.error("getUserCredits failed", error);
    res.status(500).json({ message: error.message });
  }
};

//Controller Function to create New Project
export const createUserProject = async (req: Request, res: Response) => {
  const userId = req.userId;
  // Set once the project row exists, so the catch block can post a failure message to its chat
  let createdProjectId: string | undefined;
  // Aborted by stopProjectGeneration when the user presses stop
  let generation: AbortController | undefined;
  // Only refund in the catch block if the 5 credits were actually taken
  let creditsDeducted = false;
  // Keeps a serverless function alive after res.json() while the AI generation finishes
  let releaseKeepAlive: (() => void) | undefined;
  try {
    const { initial_prompt } = req.body;
    log.info("createUserProject: start", {
      userId,
      promptLength: initial_prompt?.length,
    });
    if (!userId) {
      log.warn("createUserProject: missing userId on request");
      return res.status(401).json({ message: "Unauthorised" });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (user && user.credits < 5) {
      log.warn("createUserProject: insufficient credits", {
        userId,
        credits: user.credits,
      });
      return res
        .status(403)
        .json({ message: "add credits to create more project" });
    }

    // Create a new project
    const project = await prisma.websiteProject.create({
      data: {
        generationStatus: "GENERATING",
        name:
          initial_prompt.length > 50
            ? initial_prompt.substring(0, 47) + "..."
            : initial_prompt,
        initial_prompt,
        userId,
      },
    });
    createdProjectId = project.id;

    // Update User's Total Creation
    await prisma.user.update({
      where: { id: userId },
      data: { totalCreation: { increment: 1 } },
    });

    await prisma.conversation.create({
      data: {
        role: "user",
        content: initial_prompt,
        projectId: project.id,
      },
    });

    await prisma.user.update({
      where: { id: userId },
      data: { credits: { decrement: 5 } },
    });
    creditsDeducted = true;

    log.info("createUserProject: project created, credits deducted", {
      userId,
      projectId: project.id,
    });
    releaseKeepAlive = keepAlive();
    res.json({ projectId: project.id });
    generation = startGeneration(userId, project.id);

    // Enhance user prompt
    log.debug("createUserProject: enhancing prompt", {
      projectId: project.id,
      model: AI_MODEL,
    });
    const promptEnhancePrompt = await openai.chat.completions.create(
      {
        model: AI_MODEL,
        messages: [
          {
            role: "system",
            content: ENHANCE_CREATE_PROMPT,
          },
          {
            role: "user",
            content: initial_prompt,
          },
        ],
      },
      { signal: generation.signal },
    );

    const enhancePrompt = promptEnhancePrompt.choices[0].message.content;
    log.debug("createUserProject: prompt enhanced", {
      projectId: project.id,
      enhancedLength: enhancePrompt?.length ?? 0,
      finishReason: promptEnhancePrompt.choices[0].finish_reason,
    });

    await prisma.conversation.create({
      data: {
        role: "assistant",
        content: `I' ve enhanced your prompt to : "${enhancePrompt}"`,
        projectId: project.id,
      },
    });

    await prisma.conversation.create({
      data: {
        role: "assistant",
        content: "now generating your website...",
        projectId: project.id,
      },
    });

    // Generate website code
    log.debug("createUserProject: generating code", {
      projectId: project.id,
      model: AI_MODEL,
    });
    // Streamed: a full page takes minutes on free models, which a fixed request timeout can't allow
    const { content: code, finishReason } = await streamCompletion(
      [
        {
          role: "system",
          content: GENERATE_PROMPT,
        },
        {
          role: "user",
          content: enhancePrompt || "",
        },
      ],
      generation.signal,
    );
    log.debug("createUserProject: code generated", {
      projectId: project.id,
      codeLength: code.length,
      finishReason,
    });

    // Empty output or output cut off by the token limit (truncated HTML must never be saved)
    if (!code || finishReason === "length") {
      log.warn(
        "createUserProject: model returned empty code, refunding credits",
        {
          projectId: project.id,
          userId,
        },
      );
      await prisma.conversation.create({
        data: {
          role: "assistant",
          content: "Unable to generate the code, please try again",
          projectId: project.id,
        },
      });
      await prisma.user.update({
        where: { id: userId },
        data: { credits: { increment: 5 } },
      });
      await prisma.websiteProject.update({
        where: { id: project.id },
        data: { generationStatus: "FAILED" },
      });

      return;
    }

    // Stop pressed just as the model finished: don't save the result
    generation.signal.throwIfAborted();

    // Create version of the project
    const version = await prisma.version.create({
      data: {
        code: code
          .replace(/```[a-z]*\n?/gi, "")
          .replace(/```$/g, "")
          .trim(),
        description: "Initial Version",
        projectId: project.id,
      },
    });

    await prisma.conversation.create({
      data: {
        role: "assistant",
        content:
          "I've created your website! You can now preview it and request any changes.",
        projectId: project.id,
      },
    });

    await prisma.websiteProject.update({
      where: { id: project.id },
      data: {
        current_code: version.code,
        current_version_index: version.id,
        generationStatus: "COMPLETED",
      },
    });
    log.info("createUserProject: done", {
      projectId: project.id,
      versionId: version.id,
    });
  } catch (error: any) {
    const stoppedByUser = generation?.signal.aborted ?? false;
    if (stoppedByUser) {
      log.info("createUserProject: stopped by user, refunding 5 credits", {
        userId,
        projectId: createdProjectId,
      });
    } else {
      log.error(
        `createUserProject failed (status=${error?.status ?? "n/a"}, code=${error?.code ?? "n/a"}), refunding 5 credits`,
        error,
      );
    }
    if (creditsDeducted) {
      await prisma.user.update({
        where: { id: userId },
        data: {
          credits: { increment: 5 },
        },
      });
    }
    // Record the outcome so a page refresh shows the real state (not "still generating")
    if (createdProjectId) {
      try {
        await prisma.websiteProject.update({
          where: { id: createdProjectId },
          data: { generationStatus: stoppedByUser ? "STOPPED" : "FAILED" },
        });
      } catch (statusError) {
        log.error("createUserProject: failed to save generation status", statusError);
      }
    }
    // Tell the user in the chat so the editor isn't left waiting on a project that will never get code
    if (createdProjectId) {
      try {
        await prisma.conversation.create({
          data: {
            role: "assistant",
            content: stoppedByUser
              ? "Generation stopped"
              : "Generation failed, please retry",
            projectId: createdProjectId,
          },
        });
      } catch (convError) {
        log.error("createUserProject: failed to save failure message", convError);
      }
    }
    if (!res.headersSent) {
      res.status(500).json({ message: error.message });
    }
  } finally {
    if (generation && userId && createdProjectId) {
      endGeneration(userId, createdProjectId, generation);
    }
    releaseKeepAlive?.();
  }
};

// Controller Function to Get a single user project
export const getUserProject = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorised" });
    }

    const { projectId } = req.params;

    if (typeof projectId !== "string") {
      log.warn("getUserProject: invalid projectId param", {
        projectId,
        params: req.params,
      });
      return res.status(400).json({
        message: "Invalid project ID",
      });
    }

    const project = await prisma.websiteProject.findUnique({
      where: { id: projectId, userId },
      include: {
        conversation: {
          orderBy: { timestamp: "asc" },
        },
        versions: { orderBy: { timestamp: "asc" } },
      },
    });

    log.debug("getUserProject: fetched", {
      userId,
      projectId,
      found: Boolean(project),
      hasCode: Boolean(project?.current_code),
      conversations: project?.conversation.length,
      versions: project?.versions.length,
    });
    res.json({ project });
  } catch (error: any) {
    log.error("getUserProject failed", error);
    res.status(500).json({ message: error.message });
  }
};

// Controller function to get all users project
export const getUserProjects = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorised" });
    }

    const projects = await prisma.websiteProject.findMany({
      where: { userId },
      orderBy: {
        updatedAt: "desc",
      },
    });

    log.debug("getUserProjects: fetched", { userId, count: projects.length });
    res.json({ projects });
  } catch (error: any) {
    log.error("getUserProjects failed", error);
    res.status(500).json({ message: error.message });
  }
};

// Controller Function to Toggle Project Publish
export const togglePublish = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorised" });
    }

    const { projectId } = req.params;

    if (typeof projectId !== "string") {
      return res.status(400).json({
        message: "Invalid project ID",
      });
    }
    const project = await prisma.websiteProject.findUnique({
      where: { id: projectId, userId },
    });

    if (!project) {
      log.warn("togglePublish: project not found", { userId, projectId });
      return res.status(404).json({ message: "Project not found" });
    }

    await prisma.websiteProject.update({
      where: { id: projectId },
      data: { isPublished: !project.isPublished },
    });
    log.info("togglePublish: toggled", {
      projectId,
      isPublished: !project.isPublished,
    });

    res.json({
      message: project.isPublished
        ? "Project Unpublished"
        : "Project Published",
    });
  } catch (error: any) {
    log.error("togglePublish failed", error);
    res.status(500).json({ message: error.message });
  }
};

// Controller Function to Purchase Credits
export const purchaseCredits = async (req: Request, res: Response) => {
  try {
    interface Plan {
      credits: number;
      amount: number;
    }

    const plans = {
      basic: { credits: 100, amount: 5 },
      pro: { credits: 400, amount: 19 },
      enterprise: { credits: 1000, amount: 49 },
    };

    const userId = req.userId;
    const { planId } = req.body as { planId: keyof typeof plans };
    const origin = req.headers.origin as string
    const plan: Plan = plans[planId];

    if (!plan) {
      return res.status(404).json({ message: "Plan not found" });
    }

    const transaction = await prisma.transaction.create({
      data: {
        userId: userId!,
        planId: req.body.planId,
        amount: plan.amount,
        credits: plan.credits,
      },
    });

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);

    const session = await stripe.checkout.sessions.create({
      success_url: `${origin}/loading`,
      cancel_url: `${origin}`,
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `StackForge - ${plan.credits} credits`,
            },
            unit_amount: Math.floor(transaction.amount) * 100,
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      metadata: {
        transactionId: transaction.id,
        appId: "StackForge",
      },
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60, // Expires in 30 minutes
    });

    res.json({ payment_link: session.url });
  } catch (error: any) {
    console.log(error.code || error.message);
    res.status(500).json({ message: error.message });
  }
};
