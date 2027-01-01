import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { SpecialistMark } from "./SpecialistMark";

it("fills the hex with the specialist colour", () => {
  const { container } = render(<SpecialistMark name="Finance" />);
  expect(container.querySelector("path")?.getAttribute("fill")).toBe("#D12A89");
});
