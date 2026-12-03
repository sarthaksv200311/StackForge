import { Request, Response } from "express";
import prisma from "../lib/prisma.js";
import openai, { AI_MODEL } from "../configs/openai.js";
import { ENHANCE_REVISION_PROMPT, REVISION_PROMPT } from "../configs/prompts.js";
import { createLogger } from "../lib/logger.js";
import { streamCompletion } from "../lib/streamCompletion.js";
import {
  endGeneration,
  isGenerationActive,
  startGeneration,
  stopGeneration,
} from "../lib/generationRegistry.js";

const log = createLogger("projectController");

// Controller Function to stop an in-flight generation (the chat "stop" button)
export const stopProjectGeneration = async (req: Request, res: Response) => {
  const userId = req.userId;
  const projectId = req.params.projectId as string;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorised" });
  }
  const stopped = stopGeneration(userId, projectId);
  log.info("stopProjectGeneration", { userId, projectId, stopped });
  res.json({
    stopped,
    message: stopped ? "Generation stopped" : "Nothing to stop",
  });
};

// Controller Function to Make Revision
export const makeRevision = async (req: Request, res: Response) => {
  const userId = req.userId;
  // Aborted by stopProjectGeneration when the user presses stop
  let generation: AbortController | undefined;
  // Only refund in the catch block if the 5 credits were actually taken
  let creditsDeducted = false;
  try {
    const projectId = req.params.projectId as string;
    const { message } = req.body;
    log.info("makeRevision: start", {
      userId,
      projectId,
      messageLength: message?.length,
    });

    if (!userId) {
      return res.status(401).json({ message: "Unauthorised" });
    }

    // One generation per project at a time (a double-click must not start a second, double-charged run)
    if (isGenerationActive(userId, projectId)) {
      log.warn("makeRevision: generation already running", { userId, projectId });
      return res
        .status(409)
        .json({ message: "A generation is already running for this project" });
    }

    // Register right away (before the slow database steps) so the stop button can
    // reach this request even if it is pressed a moment after sending
    generation = startGeneration(userId, projectId);

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!userId || !user) {
      log.warn("makeRevision: user missing/unauthorised", { userId });
      return res.status(401).json({ message: "Unauthorised" });
    }

    if (user.credits < 5) {
      log.warn("makeRevision: insufficient credits", {
        userId,
        credits: user.credits,
      });
      return res
        .status(403)
        .json({ message: "add more credits to make changes" });
    }

    if (!message || message.trim() === "") {
      log.warn("makeRevision: empty message", { userId, projectId });
      return res.status(403).json({ message: "Please enter a valid prompt" });
    }

    const currentProject = await prisma.websiteProject.findUnique({
      where: { id: projectId, userId },
      include: { versions: true },
    });

    if (!currentProject) {
      log.warn("makeRevision: project not found", { userId, projectId });
      return res.status(404).json({ message: "Project not found" });
    }

    // Stop pressed before anything was charged or saved: bail out cleanly
    generation.signal.throwIfAborted();

    await prisma.conversation.create({
      data: {
        role: "user",
        content: message,
        projectId,
      },
    });

    await prisma.user.update({
      where: { id: userId },
      data: {
        credits: { decrement: 5 },
      },
    });
    creditsDeducted = true;
    await prisma.websiteProject.update({
      where: { id: projectId },
      data: { generationStatus: "GENERATING" },
    });
    log.debug("makeRevision: credits deducted, enhancing prompt", {
      projectId,
      currentCodeLength: currentProject.current_code?.length ?? 0,
    });

    // Enhance user prompt
    const promptEnhancePrompt = await openai.chat.completions.create(
      {
        model: AI_MODEL,
        messages: [
          {
            role: "system",
            content: ENHANCE_REVISION_PROMPT,
          },
          {
            role: "user",
            content: `User's request: ${message}`,
          },
        ],
      },
      { signal: generation.signal },
    );

    const enhancedPrompt = promptEnhancePrompt.choices[0].message.content;
    log.debug("makeRevision: prompt enhanced", {
      projectId,
      enhancedLength: enhancedPrompt?.length ?? 0,
      finishReason: promptEnhancePrompt.choices[0].finish_reason,
    });

    await prisma.conversation.create({
      data: {
        role: "assistant",
        content: `I've enhanced your prompt to: ${enhancedPrompt}`,
        projectId,
      },
    });

    await prisma.conversation.create({
      data: {
        role: "assistant",
        content: `Now making changes to your website...`,
        projectId,
      },
    });

    // Generate website code
    log.debug("makeRevision: generating code", {
      projectId,
      model: AI_MODEL,
      currentCodeLength: currentProject.current_code?.length ?? 0,
    });
    // Streamed: a full page takes minutes on free models, which a fixed request timeout can't allow
    const { content: code, finishReason } = await streamCompletion(
      [
        {
          role: "system",
          content: REVISION_PROMPT,
        },
        {
          role: "user",
          content: `Here is current website code: "${currentProject.current_code}" The user wants this change: "${enhancedPrompt}"`,
        },
      ],
      generation.signal,
    );
    log.debug("makeRevision: code generated", {
      projectId,
      codeLength: code.length,
      finishReason,
    });

    // Empty output or output cut off by the token limit (truncated HTML must never be saved)
    if (!code || finishReason === "length") {
      log.warn(
        `makeRevision: ${!code ? "model returned empty code" : "output truncated (finish_reason=length)"}, refunding credits`,
        { projectId, userId, codeLength: code.length, finishReason },
      );
      await prisma.conversation.create({
        data: {
          role: "assistant",
          content:
            finishReason === "length"
              ? "The generated code was cut off because it was too long. Please try again."
              : "Unable to generate the code, please try again",
          projectId,
        },
      });
      await prisma.user.update({
        where: { id: userId },
        data: { credits: { increment: 5 } },
      });
      await prisma.websiteProject.update({
        where: { id: projectId },
        data: { generationStatus: "FAILED" },
      });

      return res
        .status(500)
        .json({ message: "Unable to generate the code, please try again" });
    }

    // Stop pressed just as the model finished: don't save the result
    generation.signal.throwIfAborted();

    const version = await prisma.version.create({
      data: {
        code: code
          .replace(/```[a-z]*\n?/gi, "")
          .replace(/```$/g, "")
          .trim(),
        description: "changes made",
        projectId,
      },
    });

    await prisma.conversation.create({
      data: {
        role: "assistant",
        content:
          "I've made the changes to your website! You can now preview it",
        projectId,
      },
    });

    await prisma.websiteProject.update({
      where: { id: projectId },
      data: {
        current_code: code
          .replace(/```[a-z]*\n?/gi, "")
          .replace(/```$/g, "")
          .trim(),
        current_version_index: version.id,
        generationStatus: "COMPLETED",
      },
    });

    log.info("makeRevision: done", { projectId, versionId: version.id });
    res.json({ message: "Changes made successfully" });
  } catch (error: any) {
    const stoppedByUser = generation?.signal.aborted ?? false;
    if (stoppedByUser) {
      log.info("makeRevision: stopped by user, refunding 5 credits", {
        userId,
        projectId: req.params.projectId,
      });
    } else {
      log.error(
        `makeRevision failed (status=${error?.status ?? "n/a"}, code=${error?.code ?? "n/a"}), refunding 5 credits`,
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
    if (creditsDeducted) {
      try {
        await prisma.websiteProject.update({
          where: { id: req.params.projectId as string },
          data: { generationStatus: stoppedByUser ? "STOPPED" : "FAILED" },
        });
      } catch (statusError) {
        log.error("makeRevision: failed to save generation status", statusError);
      }
    }
    // Tell the user in the chat so the UI isn't stuck on "Now making changes..."
    try {
      await prisma.conversation.create({
        data: {
          role: "assistant",
          content: stoppedByUser
            ? "Generation stopped"
            : "Generation failed, please retry",
          projectId: req.params.projectId as string,
        },
      });
    } catch (convError) {
      log.error("makeRevision: failed to save failure message", convError);
    }
    if (!res.headersSent) {
      // 499 = client closed/cancelled the request
      res
        .status(stoppedByUser ? 499 : 500)
        .json({ message: stoppedByUser ? "Generation stopped" : error.message });
    }
  } finally {
    if (generation) {
      endGeneration(userId as string, req.params.projectId as string, generation);
    }
  }
};

// Controller Function to rollback to a specific version
export const rollbackToVersion = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorised" });
    }

    const projectId = req.params.projectId as string;
    const versionId = req.params.versionId as string;
    log.info("rollbackToVersion: start", { userId, projectId, versionId });

    const project = await prisma.websiteProject.findUnique({
      where: { id: projectId, userId },
      include: { versions: true },
    });

    if (!project) {
      log.warn("rollbackToVersion: project not found", { userId, projectId });
      return res.status(404).json({ message: "Project not found" });
    }

    const version = project.versions.find(
      (version) => version.id === versionId,
    );

    if (!version) {
      log.warn("rollbackToVersion: version not found", { projectId, versionId });
      return res.status(404).json({ message: "Version not found" });
    }

    await prisma.websiteProject.update({
      where: { id: projectId, userId },
      data: {
        current_code: version.code,
        current_version_index: version.id,
      },
    });

    await prisma.conversation.create({
      data: {
        role: "assistant",
        content:
          "I've rolled back your website to selected version. You can now preview it",
        projectId,
      },
    });

    log.info("rollbackToVersion: done", { projectId, versionId });
    res.json({ message: "Version rolled back" });
  } catch (error: any) {
    log.error("rollbackToVersion failed", error);
    res.status(500).json({ message: error.message });
  }
};

// Controller Function to delete a project
export const deleteProject = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorised" });
    }

    const projectId = req.params.projectId as string;

    await prisma.websiteProject.delete({
      where: { id: projectId, userId },
    });

    log.info("deleteProject: deleted", { userId, projectId });
    res.json({ message: "Project deleted successfully" });
  } catch (error: any) {
    log.error("deleteProject failed", error);
    res.status(500).json({ message: error.message });
  }
};

// Controller for getting project code for preview
export const getProjectCode = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const projectId = req.params.projectId as string;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorised" });
    }

    const project = await prisma.websiteProject.findUnique({
      where: { id: projectId, userId },
      include: { versions: true },
    });

    if (!project) {
      log.warn("getProjectCode: project not found", { userId, projectId });
      return res.status(404).json({ message: "Project Not found" });
    }

    log.debug("getProjectCode: fetched", {
      projectId,
      versions: project.versions.length,
    });
    return res.json({ project });
  } catch (error: any) {
    log.error("getProjectCode failed", error);
    res.status(500).json({ message: error.message });
  }
};

// Get published projects
export const getPublishedProjects = async (req: Request, res: Response) => {
  try {
    const projects = await prisma.websiteProject.findMany({
      where: { isPublished: true },
      // Only the author's display name is needed (never expose email etc.)
      include: { user: { select: { name: true } } },
    });

    log.debug("getPublishedProjects: fetched", { count: projects.length });
    return res.json({ projects });
  } catch (error: any) {
    log.error("getPublishedProjects failed", error);
    res.status(500).json({ message: error.message });
  }
};

// Get a single project by id
export const getProjectById = async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const project = await prisma.websiteProject.findFirst({
      where: { id: projectId },
    });

    if (!project || !project.isPublished || !project?.current_code) {
      log.warn("getProjectById: not found / unpublished / no code", {
        projectId,
        found: Boolean(project),
        isPublished: project?.isPublished,
        hasCode: Boolean(project?.current_code),
      });
      return res.status(404).json({ message: "Project not found" });
    }

    log.debug("getProjectById: fetched", { projectId });
    res.json({ code: project.current_code });
  } catch (error: any) {
    log.error("getProjectById failed", error);
    res.status(500).json({ message: error.message });
  }
};

// Controller to save project code
export const saveProjectCode = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const projectId = req.params.projectId as string;
    const { code } = req.body;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorised" });
    }

    if (!code) {
      log.warn("saveProjectCode: no code in body", { userId, projectId });
      return res.status(401).json({ message: "Code is required" });
    }

    const project = await prisma.websiteProject.findUnique({
      where: { id: projectId, userId },
    });

    if (!project) {
      log.warn("saveProjectCode: project not found", { userId, projectId });
      return res.status(404).json({ message: "Project not found" });
    }

    await prisma.websiteProject.update({
      where: { id: projectId },
      data: { current_code: code, current_version_index: "" },
    });

    log.info("saveProjectCode: saved", { projectId, codeLength: code.length });
    res.json({ message: "Project saved successfully" });
  } catch (error: any) {
    log.error("saveProjectCode failed", error);
    res.status(500).json({ message: error.message });
  }
};
