import { z } from "zod";

// Zod probes `new Function("")` to decide whether it may compile parsers. Under our
// Content-Security-Policy (no `unsafe-eval`) that probe is reported as a violation even
// though zod catches it. `jitless` skips the probe and uses the plain parser, which is
// plenty fast for backup files and view settings. Import this file before any schema.
z.config({ jitless: true });
