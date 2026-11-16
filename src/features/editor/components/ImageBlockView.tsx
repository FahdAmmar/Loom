import { ImageIcon, Loader2, Pencil, Upload, X } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { MAX_UPLOAD_BYTES, readFileAsDataUrl } from "@/features/editor/uploads";
import { useToast } from "@/hooks/useToast";
import { useT } from "@/i18n/useT";

interface ImageBlockViewProps {
  url: string;
  alt?: string;
  caption?: string;
  onChange: (content: { url: string; alt?: string; caption?: string }) => void;
  onBackspaceEmpty: () => void;
}

export function ImageBlockView({
  url,
  alt,
  caption,
  onChange,
  onBackspaceEmpty,
}: ImageBlockViewProps) {
  const { toast } = useToast();
  const t = useT();
  const [isEnlarged, setEnlarged] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isEditing, setEditing] = useState(url === "");
  const [isUploading, setUploading] = useState(false);
  const [draftUrl, setDraftUrl] = useState(url);
  const [draftAlt, setDraftAlt] = useState(alt ?? "");

  function commit(nextUrl = draftUrl, nextAlt = draftAlt) {
    if (nextUrl.trim()) {
      onChange({ url: nextUrl.trim(), alt: nextAlt.trim() || undefined, caption });
      setEditing(false);
    }
  }

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be picked again after an error
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast(t("upload.notImage"), "error");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast(
        t("upload.imageTooLarge", { max: Math.round(MAX_UPLOAD_BYTES / 1024 / 1024) }),
        "error",
      );
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setDraftUrl(dataUrl);
      commit(dataUrl, draftAlt || file.name.replace(/\.[^.]+$/, ""));
    } catch {
      toast(t("upload.readFailed"), "error");
    } finally {
      setUploading(false);
    }
  }

  if (isEditing) {
    return (
      <div className="border-border flex flex-col gap-3 rounded-md border border-dashed p-4">
        <div className="text-muted-foreground flex items-center gap-2 text-sm">
          <ImageIcon className="size-4" />
          {t("image.add")}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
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
        >
          {isUploading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Upload className="size-3.5" />
          )}
          {t(isUploading ? "upload.uploading" : "upload.chooseFile")}
        </Button>

        <div className="text-text-faint flex items-center gap-2 text-xs">
          <div className="border-border h-px flex-1 border-t" />
          {t("image.orLink")}
          <div className="border-border h-px flex-1 border-t" />
        </div>

        <input
          value={draftUrl}
          onChange={(e) => setDraftUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Backspace" && draftUrl === "") onBackspaceEmpty();
          }}
          placeholder="https://example.com/image.png"
          className="border-border focus-visible:border-ring rounded-md border bg-transparent px-2.5 py-1.5 text-sm outline-none"
        />
        <input
          value={draftAlt}
          onChange={(e) => setDraftAlt(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          placeholder={t("image.altPlaceholder")}
          className="border-border focus-visible:border-ring rounded-md border bg-transparent px-2.5 py-1.5 text-sm outline-none"
        />
        <Button
          size="sm"
          className="self-start"
          onClick={() => commit()}
          disabled={!draftUrl.trim()}
        >
          {t("image.addConfirm")}
        </Button>
      </div>
    );
  }

  return (
    <figure className="group relative">
      <button
        type="button"
        onClick={() => setEnlarged(true)}
        aria-label={t("image.enlarge")}
        className="block w-full cursor-zoom-in rounded-md"
      >
        <img
          src={url}
          alt={alt ?? ""}
          className="aspect-video max-h-[28rem] w-full rounded-md object-contain"
        />
      </button>
      <Dialog
        open={isEnlarged}
        onClose={() => setEnlarged(false)}
        aria-label={alt || t("image.fallbackAlt")}
        className="max-h-[92dvh] w-auto max-w-[min(96vw,80rem)] bg-transparent"
      >
        <div className="relative">
          <img
            src={url}
            alt={alt ?? ""}
            className="max-h-[88dvh] max-w-full rounded-lg object-contain"
          />
          <button
            type="button"
            onClick={() => setEnlarged(false)}
            aria-label={t("image.close")}
            className="absolute end-2 top-2 flex size-8 items-center justify-center rounded-md bg-black/60 text-white hover:bg-black/80"
          >
            <X className="size-4" />
          </button>
        </div>
      </Dialog>
      <button
        type="button"
        onClick={() => {
          setDraftUrl(url);
          setDraftAlt(alt ?? "");
          setEditing(true);
        }}
        aria-label={t("image.edit")}
        className="bg-background/90 text-muted-foreground absolute end-2 top-2 flex size-8 items-center justify-center rounded-md opacity-0 group-hover:opacity-100"
      >
        <Pencil className="size-3.5" />
      </button>
      {caption && (
        <figcaption className="text-text-faint mt-1.5 text-center text-sm">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
