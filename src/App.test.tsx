import { screen } from "@testing-library/react";
import { useParams } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { renderWithApp } from "@/test/render";
import App from "./App";

const { probe } = vi.hoisted(() => ({
  probe: (name: string) =>
    function Probe() {
      const params = useParams();
      return <p data-testid="page">{`${name} ${JSON.stringify(params)}`}</p>;
    },
}));

vi.mock("@/pages/Home/Home", () => ({ Home: probe("Home") }));
vi.mock("@/pages/SystemDetail/SystemDetail", () => ({ SystemDetail: probe("SystemDetail") }));
vi.mock("@/pages/Publish/EditListing", () => ({ EditListing: probe("EditListing") }));
vi.mock("@/pages/HFModelDetail/HFModelDetail", () => ({ HFModelDetail: probe("HFModelDetail") }));
vi.mock("@/pages/ModelDetail/ModelDetail", () => ({ ModelDetail: probe("ModelDetail") }));
vi.mock("@/pages/Publish/Publish", () => ({ Publish: probe("Publish") }));
vi.mock("@/pages/Me/Me", () => ({ Me: probe("Me") }));
vi.mock("@/pages/Staff/Staff", () => ({ Staff: probe("Staff") }));
vi.mock("@/pages/Profile/Profile", () => ({
  Profile: ({ handle }: { handle: string }) => <p data-testid="page">{`Profile ${handle}`}</p>,
}));

describe("App routes", () => {
  it.each([
    ["/", 'Home {}'],
    ["/systems/contract-reviewer", 'SystemDetail {"slug":"contract-reviewer"}'],
    ["/systems/a%20b/edit", 'EditListing {"slug":"a b"}'],
    ["/models/hf/meta-llama/Llama-3.1-8B", 'HFModelDetail {"owner":"meta-llama","repo":"Llama-3.1-8B"}'],
    ["/models/openai/gpt-5.1", 'ModelDetail {"provider":"openai","*":"gpt-5.1"}'],
    ["/models/deepinfra/org/model%3A1", 'ModelDetail {"provider":"deepinfra","*":"org/model:1"}'],
    ["/publish", "Publish {}"],
    ["/me", "Me {}"],
    ["/staff", "Staff {}"],
    ["/@kim_1", "Profile kim_1"],
  ])("%s", (route, text) => {
    renderWithApp(<App />, { route });
    expect(screen.getByTestId("page").textContent).toBe(text);
  });

  it.each(["/kim", "/@Kim", "/@k", "/nope/deeper", "/systems"])("%s is NotFound", (route) => {
    renderWithApp(<App />, { route });
    expect(screen.queryByTestId("page")).toBeNull();
    expect(screen.getByText("We couldn't find that.")).toBeTruthy();
  });

  it("renders the header and footer around every page", () => {
    renderWithApp(<App />, { route: "/" });
    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("contentinfo")).toBeTruthy();
  });
});
