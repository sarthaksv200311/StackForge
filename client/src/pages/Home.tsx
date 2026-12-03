import api from "@/configs/axios";
import { authClient } from "@/lib/auth-client";
import { Loader2Icon } from "lucide-react";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { createLogger, describeError } from "@/lib/logger";

const log = createLogger("Home");

const Home = () => {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmitHandler = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (!session?.user) {
        log.warn("Submit blocked: user not signed in");
        return toast.error("Please sign in to create a project");
      } else if (!input.trim()) {
        log.warn("Submit blocked: empty prompt");
        return toast.error("Please enter a message");
      }

      setLoading(true);
      log.info("Creating project", { promptLength: input.length });
      const { data } = await api.post("/api/user/project", {
        initial_prompt: input,
      });

      setLoading(false);
      log.info("Project created, navigating", { projectId: data.projectId });
      navigate(`/projects/${data.projectId}`);
    } catch (error: any) {
      setLoading(false);
      toast.error(error?.response?.data?.message || error.message);
      log.error("Create project failed", describeError(error));
    }
  };

  return (
    <section className="relative flex flex-col items-center text-white text-sm pb-20 px-4 font-poppins overflow-hidden">
      {/* Background Glow */}
      <div className="absolute inset-0 -z-10 bg-[#060816]">
        <div className="absolute top-10 left-[-150px] h-[420px] w-[420px] rounded-full bg-[#4F7CFF]/20 blur-[120px]" />
        <div className="absolute bottom-0 right-[-150px] h-[420px] w-[420px] rounded-full bg-[#7C4DFF]/20 blur-[120px]" />
      </div>

      <a
        href="#"
        className="flex items-center gap-2 border border-[var(--border)] bg-[var(--surface)]/60 backdrop-blur rounded-full p-1 pr-3 text-sm mt-20"
      >
        <span className="bg-gradient-to-r from-[#4F7CFF] to-[#7C4DFF] text-xs px-3 py-1 rounded-full">
          NEW
        </span>

        <p className="flex items-center gap-2 text-slate-300">
          <span>Build your next full-stack app with AI</span>

          <svg
            className="mt-px"
            width="6"
            height="9"
            viewBox="0 0 6 9"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="m1 1 4 3.5L1 8"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </p>
      </a>

      <h1 className="text-center text-[40px] leading-[48px] md:text-6xl md:leading-[70px] mt-4 font-semibold max-w-3xl">
        Your{" "}
        <span className="bg-gradient-to-r from-[#4F7CFF] to-[#7C4DFF] bg-clip-text text-transparent">
          AI
        </span>{" "}
        software engineer,
        <br />
        always ready.
      </h1>

      <p className="text-center text-base text-slate-400 max-w-md mt-2">
        Design, generate, and customize full-stack applications in minutes with
        your AI software engineer.
      </p>

      <form
        onSubmit={onSubmitHandler}
        className="bg-[var(--surface)]/70 max-w-2xl w-full rounded-xl p-4 mt-10 border border-[var(--border)] focus-within:ring-2 ring-[#4F7CFF] backdrop-blur transition-all"
      >
        <textarea
          onChange={(e) => setInput(e.target.value)}
          className="bg-transparent outline-none text-slate-300 placeholder:text-slate-500 resize-none w-full"
          rows={4}
          placeholder="Describe the app you want StackForge to build..."
          required
          value={input}
        />

        <button className="ml-auto flex items-center gap-2 bg-gradient-to-r from-[#4F7CFF] to-[#7C4DFF] rounded-md px-4 py-2 hover:shadow-lg hover:shadow-[#4F7CFF]/20 transition-all">
          {!loading ? (
            "Create with AI"
          ) : (
            <>
              Creating
              <Loader2Icon className="animate-spin size-4 text-white" />
            </>
          )}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-16 md:gap-20 mx-auto mt-16">
        <img
          className="max-w-28 md:max-w-32 opacity-60 hover:opacity-100 grayscale hover:grayscale-0 transition"
          src="https://saasly.prebuiltui.com/assets/companies-logo/framer.svg"
          alt=""
        />

        <img
          className="max-w-28 md:max-w-32 opacity-60 hover:opacity-100 grayscale hover:grayscale-0 transition"
          src="https://saasly.prebuiltui.com/assets/companies-logo/huawei.svg"
          alt=""
        />

        <img
          className="max-w-28 md:max-w-32 opacity-60 hover:opacity-100 grayscale hover:grayscale-0 transition"
          src="https://saasly.prebuiltui.com/assets/companies-logo/instagram.svg"
          alt=""
        />

        <img
          className="max-w-28 md:max-w-32 opacity-60 hover:opacity-100 grayscale hover:grayscale-0 transition"
          src="https://saasly.prebuiltui.com/assets/companies-logo/microsoft.svg"
          alt=""
        />

        <img
          className="max-w-28 md:max-w-32 opacity-60 hover:opacity-100 grayscale hover:grayscale-0 transition"
          src="https://saasly.prebuiltui.com/assets/companies-logo/walmart.svg"
          alt=""
        />
      </div>
    </section>
  );
};

export default Home;
