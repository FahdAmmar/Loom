import type { BlockType } from "@/types/entities";

/** The look of each text block type, shared by the editor's blocks and the read-only embed. */
export const TEXT_VARIANT_CLASSNAMES: Partial<Record<BlockType, string>> = {
  heading1: "text-[1.5em] font-bold",
  heading2: "text-[1.25em] font-semibold",
  heading3: "text-[1.125em] font-semibold",
  quote: "italic text-muted-foreground",
  paragraph: "",
  callout: "",
};
