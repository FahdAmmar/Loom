import { describe, expect, it } from "vitest";

import { getUrlHost, MAX_WEB_URL_LENGTH, normalizeLinkUrl, normalizeWebUrl } from "@/lib/url";

describe("normalizeLinkUrl", () => {
  it("adds https:// to a bare domain", () => {
    expect(normalizeLinkUrl("example.com")).toBe("https://example.com/");
  });

  it("keeps an explicit http or https URL", () => {
    expect(normalizeLinkUrl("http://example.com/a?b=1")).toBe("http://example.com/a?b=1");
    expect(normalizeLinkUrl("https://example.com")).toBe("https://example.com/");
  });

  it("allows mailto links", () => {
    expect(normalizeLinkUrl("mailto:hi@example.com")).toBe("mailto:hi@example.com");
  });

  it("trims surrounding whitespace", () => {
    expect(normalizeLinkUrl("  example.com  ")).toBe("https://example.com/");
  });

  it("rejects script-capable and other non-web schemes", () => {
    expect(normalizeLinkUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeLinkUrl("JaVaScRiPt:alert(1)")).toBeNull();
    expect(normalizeLinkUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(normalizeLinkUrl("file:///etc/passwd")).toBeNull();
  });

  it("returns null for empty or unparseable input", () => {
    expect(normalizeLinkUrl("")).toBeNull();
    expect(normalizeLinkUrl("   ")).toBeNull();
    expect(normalizeLinkUrl("http://")).toBeNull();
  });
});

describe("normalizeWebUrl", () => {
  it("accepts http and https, adding https:// to a bare domain", () => {
    expect(normalizeWebUrl("example.com/a")).toBe("https://example.com/a");
    expect(normalizeWebUrl("http://example.com")).toBe("http://example.com/");
    expect(normalizeWebUrl("  https://example.com/x?y=1  ")).toBe("https://example.com/x?y=1");
  });

  it("refuses every other scheme, mailto included", () => {
    expect(normalizeWebUrl("mailto:hi@example.com")).toBeNull();
    expect(normalizeWebUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeWebUrl("JaVaScRiPt:alert(1)")).toBeNull();
    expect(normalizeWebUrl("data:text/html,<b>x</b>")).toBeNull();
    expect(normalizeWebUrl("ftp://example.com")).toBeNull();
    expect(normalizeWebUrl("file:///etc/passwd")).toBeNull();
  });

  it("refuses empty or unparseable input", () => {
    expect(normalizeWebUrl("")).toBeNull();
    expect(normalizeWebUrl("   ")).toBeNull();
    expect(normalizeWebUrl("http://")).toBeNull();
  });

  it("refuses an address over the length limit", () => {
    const long = `https://example.com/${"a".repeat(MAX_WEB_URL_LENGTH)}`;
    expect(normalizeWebUrl(long)).toBeNull();
    expect(normalizeWebUrl(`https://example.com/${"a".repeat(100)}`)).not.toBeNull();
  });
});

describe("getUrlHost", () => {
  it("shows the host without www. and without the path", () => {
    expect(getUrlHost("https://www.example.com/a/b?c=1")).toBe("example.com");
    expect(getUrlHost("http://docs.example.com:8080/")).toBe("docs.example.com");
  });

  it("keeps an internationalised domain in its ASCII form", () => {
    expect(getUrlHost("https://مثال.com/")).toBe("xn--mgbh0fb.com");
  });

  it("returns what it cannot parse unchanged", () => {
    expect(getUrlHost("not a url")).toBe("not a url");
  });
});
