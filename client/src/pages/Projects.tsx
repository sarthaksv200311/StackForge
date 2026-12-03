import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { Project } from "../types";
import {
  ArrowBigDownDash,
  EyeIcon,
  EyeOffIcon,
  FullscreenIcon,
  LaptopIcon,
  Loader2Icon,
  MessageSquareIcon,
  SaveIcon,
  SmartphoneIcon,
  TabletIcon,
  XIcon,
} from "lucide-react";
import Sidebar from "../components/Sidebar";
import Logo from "../components/Logo";
import {
  ProjectPreview,
  type ProjectPreviewRef,
} from "../components/ProjectPreview";
import { toast } from "sonner";
import api from "@/configs/axios";
import { authClient } from "@/lib/auth-client";
import { createLogger, describeError } from "@/lib/logger";

const log = createLogger("Projects");

const Projects = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(true);
  const [device, setDevice] = useState<"phone" | "tablet" | "desktop">(
    "desktop",
  );

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const previewRef = useRef<ProjectPreviewRef>(null);

  const fetchProject = async () => {
    try {
      log.debug("Fetching project", { projectId });
      const { data } = await api.get(`/api/user/project/${projectId}`);
      log.info("Project loaded", {
        projectId,
        hasCode: Boolean(data.project?.current_code),
        conversations: data.project?.conversation?.length,
        versions: data.project?.versions?.length,
      });
      setProject(data.project);
      // The server's status is the source of truth (survives refresh, stop and failures)
      setIsGenerating(data.project.generationStatus === "GENERATING");
      setLoading(false);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error.message);
      log.error("Failed to fetch project", {
        projectId,
        ...describeError(error),
      });
    }
  };

  const saveProject = async () => {
    if (!previewRef.current) return;
    const code = previewRef.current.getCode();
    if (!code) return;
    setIsSaving(true);
    try {
      const { data } = await api.put(`/api/project/save/${projectId}`, {
        code,
      });
      toast.success(data.message);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error.message);
      console.log(error);
    } finally {
      setIsSaving(false);
    }
  };

  //download code(index.html)
  const downloadCode = () => {
    const code = previewRef.current?.getCode() || project?.current_code;

    if (!code) return;

    const element = document.createElement("a");

    const file = new Blob([code], {
      type: "text/html",
    });

    const url = URL.createObjectURL(file);

    element.href = url;
    element.download = "index.html";

    document.body.appendChild(element);
    element.click();

    element.remove();
    URL.revokeObjectURL(url);
  };

  
  const togglePublish = async () => {
    try {
      const { data } = await api.get(`/api/user/publish-toggle/${projectId}`);
      toast.success(data.message);
      setProject((prev) =>
        prev ? { ...prev, isPublished: !prev.isPublished } : null,
      );
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error.message);
      console.log(error);
    }
  };

  useEffect(() => {
    log.debug("Session effect", {
      isPending,
      signedIn: Boolean(session?.user),
      projectId,
    });
    if (session?.user) {
      fetchProject();
    } else if (!isPending && !session?.user) {
      log.warn("Not signed in, redirecting to /");
      navigate("/");
      toast("Please login to view your projects");
    }
  }, [session?.user]);

  useEffect(() => {
    // Poll only while the server says a generation is running
    if (project?.generationStatus === "GENERATING") {
      log.info("Generation in progress, polling every 10s", { projectId });
      const intervalId = setInterval(fetchProject, 10000);
      return () => {
        log.debug("Stopped polling", { projectId });
        clearInterval(intervalId);
      };
    }
  }, [project?.generationStatus]);

  if (loading) {
    return (
      <>
        <div className="flex items-center justify-center h-screen">
          <Loader2Icon className="size-7 animate-spin text-primary" />
        </div>
      </>
    );
  }
  return project ? (
    <div className="flex flex-col h-screen w-full bg-card text-white">
      {/*builder navbar*/}
      <div className="flex max-sm:flex-col sm:items-center gap-4 px-4 py-2 no-scrollbar">
        {/* left */}
        <div className="flex items-center gap-2 sm:min-w-90 text-nowrap">
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-label="StackForge home"
          >
            <Logo markOnly className="[&>svg]:h-6 [&>svg]:w-6" />
          </button>
          <div className="max-w-64 sm:max-w-xs">
            <p className="text-sm text-medium capitalize truncate">
              {project.name}
            </p>
            <p className="text-xs text-muted-foreground -mt-0.5">
              Previewing last saved version
            </p>
          </div>
          <div className="sm:hidden flex-1 flex justify-end">
            {isMenuOpen ? (
              <MessageSquareIcon
                onClick={() => setIsMenuOpen(false)}
                className="size-6 cursor-pointer"
              />
            ) : (
              <XIcon
                onClick={() => setIsMenuOpen(true)}
                className="size-6 cursor-pointer"
              />
            )}
          </div>
        </div>
        {/* middle */}
        <div className="hidden sm:flex gap-2 bg-background p-1.5 rounded-md">
          <SmartphoneIcon
            onClick={() => setDevice("phone")}
            className={`size-6 p-1 rounded cursor-pointer ${device === "phone" ? "bg-accent" : ""}`}
          />

          <TabletIcon
            onClick={() => setDevice("tablet")}
            className={`size-6 p-1 rounded cursor-pointer ${device === "tablet" ? "bg-accent" : ""}`}
          />

          <LaptopIcon
            onClick={() => setDevice("desktop")}
            className={`size-6 p-1 rounded cursor-pointer ${device === "desktop" ? "bg-accent" : ""}`}
          />
        </div>
        {/* right */}
        <div className="flex items-center justify-end gap-3 flex-1 text-xs">
          <button
            onClick={saveProject}
            disabled={isSaving}
            className="max-sm:hidden bg-muted hover:bg-accent text-white px-3.5 py-1 flex items-center gap-2 rounded sm:rounded-sm transition-colors border border-border"
          >
            {isSaving ? (
              <Loader2Icon className="animate-spin" size={16} />
            ) : (
              <SaveIcon size={16} />
            )}
            Save
          </button>
          <Link
            target="_blank"
            to={`/preview/${projectId}`}
            className="flex items-center gap-2 px-4 py-1 rounded sm:rounded-sm border border-border hover:border-muted-foreground transition-colors"
          >
            <FullscreenIcon size={16} /> Preview
          </Link>
          <button
            onClick={downloadCode}
            className="bg-primary hover:opacity-90 text-white px-3.5 py-1 flex items-center gap-2 rounded sm:rounded-sm transition-colors"
          >
            <ArrowBigDownDash size={16} /> Download
          </button>
          <button
            onClick={togglePublish}
            className="bg-brand hover:opacity-90 text-white px-3.5 py-1 flex items-center gap-2 rounded sm:rounded-sm transition-colors"
          >
            {project.isPublished ? (
              <EyeOffIcon size={16} />
            ) : (
              <EyeIcon size={16} />
            )}
            {project.isPublished ? "Unpublish" : "Publish"}
          </button>
        </div>
      </div>
      <div className="flex-1 flex overflow-auto">
        <Sidebar
          isMenuOpen={isMenuOpen}
          project={project}
          setProject={(p) => setProject(p)}
          isGenerating={isGenerating}
          setIsGenerating={setIsGenerating}
        />
        <div className="flex-1 p-2 pl-0">
          <ProjectPreview
            ref={previewRef}
            project={project}
            isGenerating={isGenerating}
            device={device}
            showEditorPanel={true}
          />
        </div>
      </div>
    </div>
  ) : (
    <div className="flex items-center justify-center h-screen">
      <p className="text-2xl font-medium text-foreground/80">
        Unable to Load Project
      </p>
    </div>
  );
};

export default Projects;
