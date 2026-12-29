import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ProfileRef } from "@/api/types";
import { Avatar } from "./Avatar";

const who = (over: Partial<ProfileRef> = {}): ProfileRef => ({ handle: "kim_1", displayName: "Kim Lee", ...over });

describe("Avatar", () => {
  it("renders an image without a referrer for an https URL", () => {
    const { container } = render(<Avatar profile={who({ avatarURL: "https://example.com/a.png" })} size={40} />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toBe("https://example.com/a.png");
    expect(img?.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(img?.getAttribute("loading")).toBe("lazy");
    expect(img?.getAttribute("alt")).toBe("");
  });

  it.each(["http://example.com/a.png", "javascript:alert(1)", "data:image/png;base64,AAAA", "//example.com/a.png", "not a url"])(
    "falls back to initials for %s",
    (avatarURL) => {
      const { container } = render(<Avatar profile={who({ avatarURL })} size={40} />);
      expect(container.querySelector("img")).toBeNull();
      expect(container.textContent).toBe("KL");
    },
  );

  it("uses initials when there is no URL", () => {
    const { container } = render(<Avatar profile={who()} size={40} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("KL");
  });

  it("takes the first letters of at most two words, upper-cased", () => {
    expect(render(<Avatar profile={who({ displayName: "ada  byron king" })} size={32} />).container.textContent).toBe("AB");
    expect(render(<Avatar profile={who({ displayName: "Prince" })} size={32} />).container.textContent).toBe("P");
  });

  it("falls back to the handle when the name is blank", () => {
    expect(render(<Avatar profile={who({ displayName: "  " })} size={32} />).container.textContent).toBe("K");
  });

  it("sizes the box", () => {
    const { container } = render(<Avatar profile={who()} size={64} />);
    const box = container.firstElementChild as HTMLElement;
    expect(box.style.width).toBe("64px");
    expect(box.style.height).toBe("64px");
  });
});
