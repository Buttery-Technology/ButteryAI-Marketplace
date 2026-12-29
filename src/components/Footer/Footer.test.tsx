import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Footer } from "./Footer";

describe("Footer", () => {
  it("links Terms, Privacy, Content policy and the report address exactly", () => {
    render(<Footer />);
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "https://buttery.technology/terms",
        "https://buttery.technology/privacy",
        "https://buttery.technology/content-policy",
        "mailto:report@buttery.technology",
      ]),
    );
    expect(screen.getByText(/Buttery Technology, Inc\./)).toBeTruthy();
  });
});
