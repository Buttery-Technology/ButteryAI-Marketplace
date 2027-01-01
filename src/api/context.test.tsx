import { render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fakeApi } from "@/test/fakeApi";
import { ApiProvider, useApi } from "./context";

function Probe() {
  const api = useApi();
  return <p>{typeof api.me}</p>;
}

describe("ApiProvider", () => {
  it("throws outside a provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useApi())).toThrow(/ApiProvider/);
    spy.mockRestore();
  });
  it("provides the api", () => {
    render(
      <ApiProvider api={fakeApi()}>
        <Probe />
      </ApiProvider>,
    );
    expect(screen.getByText("function")).toBeTruthy();
  });
  it("fakeApi throws on an unexpected call and uses overrides", async () => {
    const api = fakeApi({ me: async () => ({ contentPolicyVersion: "v", limits: {} }) });
    expect(() => api.getProfile("x")).toThrow("unexpected call getProfile");
    await expect(api.me()).resolves.toMatchObject({ contentPolicyVersion: "v" });
    expect(Object.keys(api)).toHaveLength(40);
  });
});
