import { describe, expect, it } from "vitest";

import indexHtml from "../../index.html?raw";
import netlifyHeaders from "../../public/_headers?raw";
import vercelJson from "../../vercel.json?raw";

function cspFromNetlify(): string {
  const line = netlifyHeaders
    .split("\n")
    .find((l) => l.trim().startsWith("Content-Security-Policy:"));
  return line ? line.slice(line.indexOf(":") + 1).trim() : "";
}

function cspFromVercel(): string {
  const config = JSON.parse(vercelJson) as {
    headers: { headers: { key: string; value: string }[] }[];
  };
  const header = config.headers
    .flatMap((rule) => rule.headers)
    .find((h) => h.key === "Content-Security-Policy");
  return header?.value ?? "";
}

function directive(csp: string, name: string): string[] {
  const entry = csp.split(";").find((part) => part.trim().startsWith(`${name} `));
  return entry ? entry.trim().split(/\s+/).slice(1) : [];
}

describe("Content-Security-Policy", () => {
  it("is set on both supported hosts with the same value", () => {
    const netlify = cspFromNetlify();
    expect(netlify).not.toBe("");
    expect(cspFromVercel()).toBe(netlify);
  });

  it("runs only same-origin scripts, with no eval and no inline script", () => {
    const scripts = directive(cspFromNetlify(), "script-src");
    expect(scripts).toEqual(["'self'"]);
  });

  it("blocks plugins, base-tag injection and framing", () => {
    const csp = cspFromNetlify();
    expect(directive(csp, "object-src")).toEqual(["'none'"]);
    expect(directive(csp, "base-uri")).toEqual(["'self'"]);
    expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
  });

  it("allows only the YouTube privacy host to be framed", () => {
    expect(directive(cspFromNetlify(), "frame-src")).toEqual([
      "https://www.youtube-nocookie.com",
    ]);
  });

  it("keeps index.html free of inline scripts, which the policy would block", () => {
    const inline = [...indexHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/gi)];
    expect(inline).toHaveLength(0);
  });
});

describe("vercel.json single-page fallback", () => {
  const config = JSON.parse(vercelJson) as {
    rewrites: { source: string; destination: string }[];
  };
  const fallback = config.rewrites.find((rule) => rule.destination === "/index.html");

  function isRewritten(pathname: string): boolean {
    return new RegExp(`^${fallback?.source ?? "(?!)"}$`).test(pathname);
  }

  it("sends client-side routes to index.html so a refresh on a deep link works", () => {
    expect(fallback).toBeDefined();
    expect(isRewritten("/w/default/graph")).toBe(true);
    expect(isRewritten("/settings/data")).toBe(true);
  });

  // Vercel serves real files first; this only matters for a file that no longer exists, such as
  // a hashed chunk from the previous release. It must be a 404, not HTML under a .js name.
  it("leaves /assets/ alone so a missing hashed file is a 404", () => {
    expect(isRewritten("/assets/GraphRoute-DVjR5A2y.js")).toBe(false);
  });
});
