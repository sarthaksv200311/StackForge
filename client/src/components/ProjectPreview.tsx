import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Project } from "../types";
import { iframeScript } from "../assets/assets";
import EditorPanel from "./EditorPanel";
import LoaderSteps from "./LoaderSteps";
import { createLogger } from "../lib/logger";

const log = createLogger("ProjectPreview");

interface ProjectPreviewProps {
  project: Project;
  isGenerating: boolean;
  device?: "phone" | "tablet" | "desktop";
  showEditorPanel: boolean
}

interface ProjectPreviewRef {
  getCode: () => string | undefined;
}
const ProjectPreview = forwardRef<ProjectPreviewRef, ProjectPreviewProps>(
  (
    { project, isGenerating, device = "desktop", showEditorPanel = true },
    ref,
  ) => {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const [selectedElement, setSelectedElement] = useState<any>(null);
    const handleUpdate = (updates: any)=>{
        log.debug("Sending UPDATE_ELEMENT to iframe", updates)
        if(iframeRef.current?.contentWindow){
            iframeRef.current.contentWindow.postMessage({
                type: 'UPDATE_ELEMENT',
                payload: updates
            }, '*')
        }
    }

    const resolutions = {
      phone: "w-[412px]",
      tablet: "w-[768px]",
      desktop: "w-full",
    };

    useImperativeHandle(ref, () => ({
      getCode: () => {
        const doc = iframeRef.current?.contentDocument
        if(!doc) {
          log.warn("getCode: iframe document not available")
          return undefined
        }

        //1. Remove our selection class / attributes / outline from all elements
        doc.querySelectorAll('.ai-selected-element,[data-ai-selected]').forEach((el) => {
          el.classList.remove('ai-selected-element')
          el.removeAttribute('data-ai-selected');
          (el as HTMLElement).style.outline = '';
        })

        //2. Remove injected style + script from the document
        const previewStyle = doc.getElementById('ai-preview-style')
        if(previewStyle) previewStyle.remove()

        const previewScript = doc.getElementById('ai-preview-script')
        if (previewScript) previewScript.remove()

        //3.serialize clean HTML
        const html = doc.documentElement.outerHTML
        log.debug("getCode: serialized clean HTML", { length: html.length })
        return html
      }
    }))

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            if(event.data?.type === 'ELEMENT_SELECTED') {
                log.debug("Element selected in iframe", event.data.payload)
                setSelectedElement(event.data.payload)
            }else if(event.data?.type === 'CLEAR_SELECTION') {
                log.debug("Selection cleared in iframe")
                setSelectedElement(null)
            }
        }
        window.addEventListener('message', handleMessage)
        return ()=> window.removeEventListener('message', handleMessage)
    },[])

    const injectPreview = (html: string) => {
      if (!html) return "";
      if (!showEditorPanel) return html;

      if (html.includes("</body>")) {
        return html.replace("</body>", iframeScript + "</body>");
      } else {
        return html + iframeScript;
      }
    };
    log.debug("Render", {
      hasCode: Boolean(project.current_code),
      codeLength: project.current_code?.length ?? 0,
      isGenerating,
      device,
      showEditorPanel,
    });
    return (
      <div className="relative h-full bg-gray-900 flex-1 rounded-xl overflow-hidden max-sm:ml-2">
        {project.current_code ? (
          <>
            <iframe
              ref={iframeRef}
              srcDoc={injectPreview(project.current_code)}
              className={`h-full max-sm:w-full ${resolutions[device]} mx-auto transition-all`}
            />
            {showEditorPanel && selectedElement && (
                <EditorPanel selectedElement={selectedElement} onUpdate={handleUpdate} onClose={()=> {
                    setSelectedElement(null) 
                    if(iframeRef.current?.contentWindow) {
                        iframeRef.current.contentWindow.postMessage({type: 'CLEAR_SELECTION_REQUEST'},'*')
                    }}}
                    />
            )}
          </>
        ) : (
          isGenerating && (<LoaderSteps/>)
        )}
      </div>
    );
  },
);

export {ProjectPreview};
export type {ProjectPreviewRef}
