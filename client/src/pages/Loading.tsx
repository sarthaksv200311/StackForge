import { Loader2Icon } from "lucide-react";
import React, { useEffect } from "react";

const Loading = () => {
  useEffect(() => {
    setTimeout(() => {
      window.location.href = "/";
    }, 6000);
  }, []);
  return (
    <div className="h-screen flex items-center justify-center">
      <Loader2Icon className="size-7 animate-spin text-primary" />
    </div>
  );
};

export default Loading;
