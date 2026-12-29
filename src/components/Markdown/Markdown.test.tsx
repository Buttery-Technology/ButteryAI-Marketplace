import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown } from "./Markdown";

describe("<Markdown>", () => {
  it("renders sanitized html", () => {
    const { container } = render(<Markdown source={"**hi** <script>alert(1)</script>"} className="x" />);
    expect(container.querySelector("strong")?.textContent).toBe("hi");
    expect(container.querySelector("script")).toBeNull();
    expect(container.firstElementChild?.className).toContain("x");
  });
  it("renders nothing for empty source", () => {
    const { container } = render(<Markdown source="" />);
    expect(container.innerHTML).toBe("");
  });
});
