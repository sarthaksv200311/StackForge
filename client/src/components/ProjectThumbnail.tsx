import { useEffect, useRef, useState } from "react";

// The page is rendered at a normal desktop size, then scaled down to fit the card
const PAGE_WIDTH = 1200;
const PAGE_HEIGHT = 750; // 16:10, matches the card's aspect ratio

interface ProjectThumbnailProps {
  code?: string | null;
}

const ProjectThumbnail = ({ code }: ProjectThumbnailProps) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);

  // Keep the preview filling the card as the card grows or shrinks with the grid
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => {
      setScale(box.clientWidth / PAGE_WIDTH);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={boxRef}
      className="relative w-full aspect-[16/10] bg-card overflow-hidden border-b border-border"
    >
      {code ? (
        <iframe
          srcDoc={code}
          title="Project preview"
          tabIndex={-1}
          sandbox="allow-scripts allow-same-origin"
          className="absolute top-0 left-0 origin-top-left pointer-events-none"
          style={{
            width: PAGE_WIDTH,
            height: PAGE_HEIGHT,
            transform: `scale(${scale})`,
          }}
        />
      ) : (
        <div className="flex items-center justify-center h-full text-muted-foreground">
          <p>No Preview</p>
        </div>
      )}
    </div>
  );
};

export default ProjectThumbnail;
