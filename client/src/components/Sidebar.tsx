import React, { useEffect, useRef, useState } from "react";
import type { Message, Project, Version } from "../types";
import { BotIcon, EyeIcon, SendIcon, SquareIcon, UserIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { createLogger } from "../lib/logger";
import api from "@/configs/axios";
import { toast } from "sonner";

const log = createLogger("Sidebar");

interface SidebarProps {
  isMenuOpen: boolean;
  project: Project;
  setProject: (project: Project) => void;
  isGenerating: boolean;
  setIsGenerating: (isGenerating: boolean) => void;
}

const Sidebar = ({
  isMenuOpen,
  project,
  setProject,
  isGenerating,
  setIsGenerating,
}: SidebarProps) => {
  const messageRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState("");
  // Lets the stop button cancel the pending revision request
  const abortRef = useRef<AbortController | null>(null);
  const fetchProject = async () => {
    try {
      const { data } = await api.get(`/api/user/project/${project.id}`);
      setProject(data.project);
    } catch (error: any) {
      log.error("Project fetch failed", error?.response?.data ?? error);
      toast.error(error?.response?.data?.message || error.message);
    }
  };

  const handleRollback = async (versionId: string) => {
    try {
      const confirm = window.confirm(
        "Are you sure you want to rollback to this version ?",
      );
      if (!confirm) return;
      setIsGenerating(true);
      const { data } = await api.get(
        `/api/project/rollback/${project.id}/${versionId}`,
      );
      const { data: data2 } = await api.get(`/api/user/project/${project.id}`);
      toast.success(data.message);
      setProject(data2.project);
      setIsGenerating(false);
    } catch (error: any) {
      setIsGenerating(false);
      toast.error(error?.response?.data?.message || error.message);
    }
  };

  const handleRevisions = async (e: React.FormEvent) => {
    e.preventDefault();
    // Ignore a second submit (double-click / Enter) while a generation is running
    if (isGenerating) return;
    if (!input.trim()) {
      log.warn("Revision blocked: empty message");
      return toast.error("Please enter a message");
    }
    const message = input;
    log.info("Revision submitted", {
      projectId: project.id,
      messageLength: input.length,
    });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setIsGenerating(true);
      // Clear the box now (like a chat app): the message is saved in the conversation, and an
      // empty box keeps Send disabled so a stray click after "stop" can't resend it
      setInput("");
      // Mark GENERATING right away: the page polls while the project's status is GENERATING,
      // so new conversation messages show up while the server works
      setProject({ ...project, generationStatus: "GENERATING" });

      // The server expects { message } in the body, and the request must be awaited
      const { data } = await api.post(
        `/api/project/revision/${project.id}`,
        { message },
        { signal: controller.signal },
      );
      toast.success(data.message);
    } catch (error: any) {
      // User pressed stop: handleStop already told the user, nothing to report
      if (error?.code === "ERR_CANCELED") return;
      // Put the text back so the user can retry without retyping
      setInput((current) => current || message);
      toast.error(error?.response?.data?.message || error.message);
      log.error("Revision failed", error?.response?.data ?? error);
    } finally {
      // Only reset if this request is still the current one (stop already reset it)
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsGenerating(false);
        // Pull the real status/code from the server (COMPLETED, FAILED, ...)
        await fetchProject();
      }
    }
  };

  // Stop button: cancel the pending request and tell the server to abort the AI call
  const handleStop = async () => {
    log.info("Generation stop requested", { projectId: project.id });
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
    // Stops the page's polling immediately; the server's real status replaces this on refresh
    setProject({ ...project, generationStatus: "STOPPED" });
    try {
      const { data } = await api.post(`/api/project/stop/${project.id}`);
      toast.info(data.message);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error.message);
      log.error("Stop request failed", error?.response?.data ?? error);
    }
    // Give the server a moment to save its "Generation stopped" chat message, then refresh
    setTimeout(fetchProject, 1500);
  };

  useEffect(() => {
    if (messageRef.current) {
      messageRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [project.conversation.length, isGenerating]);

  return (
    <div
      className={`h-full  sm:max-w-sm rounded-xl bg-card border-border transition-all ${isMenuOpen ? "max-sm:w-0 overflow-hidden" : "w-full"}`}
    >
      <div className="flex flex-col h-full">
        {/* Messages container */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-3 flex flex-col gap-4">
          {[...project.conversation, ...project.versions]
            .sort(
              (a, b) =>
                new Date(a.timestamp).getTime() -
                new Date(b.timestamp).getTime(),
            )
            .map((message) => {
              const isMessage = "content" in message;

              if (isMessage) {
                const msg = message as Message;
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center">
                        <BotIcon className="size-5 text-white" />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] p-2 px-4 rounded-2xl shadow-sm text-sm mt-5 leading-relaxed ${isUser ? "bg-brand text-white rounded-tr-none" : "rounded-tl-none bg-muted text-foreground"}`}
                    >
                      {msg.content}
                    </div>
                    {isUser && (
                      <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center">
                        <UserIcon className="size-5 text-foreground/80" />
                      </div>
                    )}
                  </div>
                );
              } else {
                const ver = message as Version;
                return (
                  <div
                    key={ver.id}
                    className="w-4/5 mx-auto my-2 p-3 rounded-xl bg-muted text-foreground shadow flex flex-col gap-2"
                  >
                    <div className="text-xs font-medium">
                      code updated <br />
                      <span className="text-muted-foreground text-xs font-normal">
                        {new Date(ver.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      {project.current_version_index === ver.id ? (
                        <button className="px-3 py-1 rounded-md text-xs bg-accent">
                          Current version
                        </button>
                      ) : (
                        <button
                          onClick={() => handleRollback(ver.id)}
                          className="px-3 py-1 rounded-md text-xs bg-brand hover:opacity-90 text-white"
                        >
                          Roll back to this version
                        </button>
                      )}
                      <Link
                        target="_blank"
                        to={`/preview/${project.id}/${ver.id}`}
                      >
                        <EyeIcon className="size-6 p-1 bg-accent hover:bg-primary transition-colors rounded" />
                      </Link>
                    </div>
                  </div>
                );
              }
            })}
          {isGenerating && (
            <div className="flex items-start gap-3 justify-start">
              <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center">
                <BotIcon className="size-5 text-white" />
              </div>
              {/* three dot loader */}
              <div className="flex gap-1.5 h-full items-end">
                <span
                  className="size-2 rounded-full animate-bounce bg-muted-foreground"
                  style={{ animationDelay: "0s" }}
                />
                <span
                  className="size-2 rounded-full animate-bounce bg-muted-foreground"
                  style={{ animationDelay: "0.2s" }}
                />
                <span
                  className="size-2 rounded-full animate-bounce bg-muted-foreground"
                  style={{ animationDelay: "0.4s" }}
                />
              </div>
            </div>
          )}
          <div ref={messageRef} />
        </div>
        {/* Input area */}
        <form onSubmit={handleRevisions} className="m-3 relative">
          <div className="flex items-center gap-2">
            <textarea
              onChange={(e) => setInput(e.target.value)}
              value={input}
              rows={4}
              placeholder="Describe your website or request changes..."
              className="flex-1 p-3 rounded-xl resize-none text-sm outline-none ring ring-border focus:ring-primary bg-muted text-foreground placeholder-muted-foreground transition-all"
              disabled={isGenerating}
            />
            {isGenerating ? (
              // ChatGPT-style stop button: white circle with a filled square
              <button
                type="button"
                onClick={handleStop}
                aria-label="Stop generating"
                title="Stop generating"
                className="absolute bottom-2.5 right-2.5 size-7 rounded-full bg-foreground hover:bg-foreground/80 flex items-center justify-center transition-colors"
              >
                <SquareIcon className="size-3 fill-background text-background" />
              </button>
            ) : (
              <button
                disabled={!input.trim()}
                className="absolute bottom-2.5 right-2.5 rounded-full bg-brand hover:opacity-90 text-white transition-colors disabled:opacity-60"
              >
                <SendIcon className="size-7 p-1.5 text-white" />
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export default Sidebar;
