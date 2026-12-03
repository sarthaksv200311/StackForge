import { useState, useEffect } from "react";
import { assets } from "../assets/assets";
import { Link, useNavigate } from "react-router-dom";
import { authClient } from "@/lib/auth-client";
import { UserButton } from "@daveyplate/better-auth-ui";
import api from "@/configs/axios";
import { toast } from "sonner";
import { createLogger, describeError } from "@/lib/logger";

const log = createLogger("Navbar");

const Navbar = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const [credits, setCredits] = useState(0);

  const { data: session } = authClient.useSession();

  const getCredits = async () => {
    try {
      const { data } = await api.get("/api/user/credits");
      log.debug("Credits loaded", { credits: data.credits });
      setCredits(data.credits);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error.message);
      log.error("Failed to load credits", describeError(error));
    }
  };

  useEffect(() => {
    log.debug("Session changed", { signedIn: Boolean(session?.user) });
    if (session?.user) {
      getCredits();
    }
  }, [session?.user]);

  return (
    <>
      <nav className="z-50 flex items-center justify-between w-full py-4 px-4 md:px-16 lg:px-24 xl:px-32 backdrop-blur border-b border-[#1F2A44] text-white bg-[#0B1020]/70">
        <Link to="/">
          {/* Only increased size */}
          <img
            src={assets.logo}
            alt="logo"
            className="h-10 w-auto sm:h-12 object-contain"
          />
        </Link>

        <div className="hidden md:flex items-center gap-8 transition duration-500">
          <Link className="hover:text-[#4F7CFF] transition" to="/">
            Home
          </Link>

          <Link className="hover:text-[#4F7CFF] transition" to="/projects">
            My Projects
          </Link>

          <Link className="hover:text-[#4F7CFF] transition" to="/community">
            Community
          </Link>

          <Link className="hover:text-[#4F7CFF] transition" to="/pricing">
            Pricing
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {!session?.user ? (
            <button
              onClick={() => navigate("/auth/signin")}
              className="px-6 py-1.5 max-sm:text-sm bg-gradient-to-r from-[#4F7CFF] to-[#7C4DFF] active:scale-95 hover:opacity-90 transition rounded"
            >
              Get started
            </button>
          ) : (
            <>
              <button className="bg-white/10 px-5 py-1.5 text-xs sm:text-sm border text-gray-200 rounded-full">
                Credits : <span className="text-indigo-300">{credits}</span>
              </button>
              <UserButton size="icon" />
            </>
          )}

          <button
            id="open-menu"
            className="md:hidden active:scale-90 transition"
            onClick={() => setMenuOpen(true)}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 5h16" />
              <path d="M4 12h16" />
              <path d="M4 19h16" />
            </svg>
          </button>
        </div>
      </nav>

      {/* Mobile Menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-[100] bg-[#060816]/95 text-white backdrop-blur flex flex-col items-center justify-center text-lg gap-8 md:hidden transition-transform duration-300">
          <Link to="/" onClick={() => setMenuOpen(false)}>
            Home
          </Link>

          <Link to="/projects" onClick={() => setMenuOpen(false)}>
            My Projects
          </Link>

          <Link to="/community" onClick={() => setMenuOpen(false)}>
            Community
          </Link>

          <Link to="/pricing" onClick={() => setMenuOpen(false)}>
            Pricing
          </Link>

          <button
            className="active:ring-3 active:ring-white aspect-square size-10 p-1 items-center justify-center bg-gradient-to-r from-[#4F7CFF] to-[#7C4DFF] hover:opacity-90 transition rounded-md flex"
            onClick={() => setMenuOpen(false)}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* StackForge Background */}
      <div className="absolute inset-0 -z-10 overflow-hidden bg-[#060816]">
        <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-[#4F7CFF]/20 rounded-full blur-[150px]" />
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-[#7C4DFF]/20 rounded-full blur-[150px]" />
      </div>
    </>
  );
};

export default Navbar;
