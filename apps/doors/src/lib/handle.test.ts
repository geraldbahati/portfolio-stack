import { describe, expect, it } from "vitest";

import { handleOf } from "./handle";

describe("handles", () => {
  it.each([
    ["mailto:hello@example.com", "hello@example.com"],
    ["https://www.linkedin.com/in/someone/", "in/someone"],
    ["https://github.com/someone", "@someone"],
    ["https://www.instagram.com/some._one/", "@some._one"],
    ["https://wa.me/254700123456", "+254 700 123 456"],
  ])("reads %s as %s", (href, handle) => {
    expect(handleOf(href)).toBe(handle);
  });
});
