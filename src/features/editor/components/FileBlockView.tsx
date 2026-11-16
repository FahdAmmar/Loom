import { FileText, Loader2, Paperclip, Upload, X } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";

import { Button } from "@/components/ui/button";
import { MAX_UPLOAD_BYTES, readFileAsDataUrl } from "@/features/editor/uploads";
import { useToast } from "@/hooks/useToast";
import { useT } from "@/i18n/useT";

interface FileBlockViewProps {
  url: string;
  name?: string;
  size?: number;
  onChange: (content: { url: string; name?: string; size?: number }) => void;
  onBackspaceEmpty: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileBlockView({
  url,
  name,
  size,
  onChange,
  onBackspaceEmpty,
}: FileBlockViewProps) {
  const { toast } = useToast();
  const t = useT();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setUploading] = useState(false);

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be picked again after an error
    if (!file) return;

    if (file.size > MAX_UPLOAD_BYTES) {
      toast(
        t("upload.fileTooLarge", { max: Math.round(MAX_UPLOAD_BYTES / 1024 / 1024) }),
        "error",
      );
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onChange({ url: dataUrl, name: file.name, size: file.size });
    } catch {
      toast(t("upload.readFailed"), "error");
    } finally {
      setUploading(false);
    }
  }

  if (!url) {
    return (
      <div className="border-border flex flex-col gap-3 rounded-md border border-dashed p-4">
        <div className="text-muted-foreground flex items-center gap-2 text-sm">
          <Paperclip className="size-4" />
          {t("file.attach")}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileSelected}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Backspace") onBackspaceEmpty();
          }}
        >
          {isUploading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Upload className="size-3.5" />
          )}
          {t(isUploading ? "upload.uploading" : "upload.chooseFile")}
        </Button>
      </div>
    );
  }

  return (
    <div className="border-border bg-muted/40 group flex items-center gap-3 rounded-md border p-3">
      <FileText className="text-muted-foreground size-6 shrink-0" />
      <div className="min-w-0 flex-1">
        <a
          href={url}
          download={name}
          className="text-foreground block truncate text-sm font-medium hover:underline"
        >
          {name || t("file.untitled")}
        </a>
        {typeof size === "number" && (
          <p className="text-text-faint text-xs">{formatBytes(size)}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onChange({ url: "", name: undefined, size: undefined })}
        aria-label={t("file.remove")}
        className="text-muted-foreground hover:bg-accent flex size-7 shrink-0 items-center justify-center rounded opacity-0 group-hover:opacity-100"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
