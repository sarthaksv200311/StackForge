import { X } from "lucide-react";
import React, { useState, useEffect } from "react";

interface EditorPanelProps {
  selectedElement: {
    tagName: string;
    className: string;
    text: string;
    styles: {
      padding: string;
      margin: string;
      backgroundColor: string;
      fontSize: string;
      color: string;
    };
  } | null;
  onUpdate: (updates: any) => void;
  onClose: () => void;
}

const EditorPanel = ({
  selectedElement,
  onUpdate,
  onClose,
}: EditorPanelProps) => {
  const [values, setValues] = useState(selectedElement);

  useEffect(() => {
    setValues(selectedElement);
  }, [selectedElement]);

  if (!selectedElement || !values) return null;

  const handleChange = (field: string, value: string) => {
    const newValues = { ...values, [field]: value };
    setValues(newValues);
    onUpdate({ [field]: value });
  };

  const handleStyleChange = (styleName: string, value: string) => {
    const newStyles = { ...values.styles, [styleName]: value };
    setValues({ ...values, styles: newStyles });
    onUpdate({ styles: { [styleName]: value } });
  };

  return (
    <div className="absolute top-4 right-4 w-80 bg-card text-foreground rounded-lg shadow-xl border border-border p-4 z-50 animate-fade-in fade-in">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-semibold text-foreground">Edit Element</h3>
        <button
          onClick={onClose}
          aria-label="Close"
          className="p-1 hover:bg-accent rounded-full"
        >
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>
      <div className="space-y-4 text-foreground">
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            Text Content
          </label>
          <textarea
            value={values.text}
            onChange={(e) => handleChange("text", e.target.value)}
            className="w-full text-sm p-2 border rounded-md focus:ring-2 focus:ring-primary border-border bg-background outline-none min-h-20 !text-foreground"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            Class Name
          </label>
          <input
            type="text"
            value={values.className || ""}
            onChange={(e) => handleChange("className", e.target.value)}
            className="w-full text-sm p-2 border rounded-md focus:ring-2 focus:ring-primary border-border bg-background outline-none min-h-20 !text-foreground"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Padding
            </label>
            <input
              type="text"
              value={values.styles.padding || ""}
              onChange={(e) => handleStyleChange("padding", e.target.value)}
              className="w-full text-sm p-2 border rounded-md focus:ring-2 focus:ring-primary border-border bg-background outline-none min-h-20 !text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Margin
            </label>
            <input
              type="text"
              value={values.styles.margin || ""}
              onChange={(e) => handleStyleChange("margin", e.target.value)}
              className="w-full text-sm p-2 border rounded-md focus:ring-2 focus:ring-primary border-border bg-background outline-none min-h-20 !text-foreground"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Font Size
            </label>
            <input
              type="text"
              value={values.styles.fontSize || ""}
              onChange={(e) => handleStyleChange("fontSize", e.target.value)}
              className="w-full text-sm p-2 border rounded-md focus:ring-2 focus:ring-primary border-border bg-background outline-none min-h-20 !text-foreground"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              BackGround
            </label>
            <div className="flex items-center gap-2 border border-border bg-background rounded-md p-1">
              <input
                type="color"
                value={
                  values.styles.backgroundColor === "rgba(0,0,0,0)"
                    ? "#ffffff"
                    : values.styles.backgroundColor || ""
                }
                onChange={(e) =>
                  handleStyleChange("backgroundColor", e.target.value)
                }
                className="w-6 h-6 cursor-pointer border-none p-0"
              />
              <span className="text-xs text-muted-foreground truncate">
                {values.styles.backgroundColor}
              </span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Text Color
            </label>
            <div className="flex items-center gap-2 border border-border bg-background rounded-md p-1">
              <input
                type="color"
                value={values.styles.color}
                onChange={(e) => handleStyleChange("color", e.target.value)}
                className="w-6 h-6 cursor-pointer border-none p-0"
              />
              <span className="text-xs text-muted-foreground truncate">
                {values.styles.color}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditorPanel;
