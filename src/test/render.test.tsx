import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Link, useParams } from "react-router-dom";
import { useApi } from "@/api/context";
import { useSession } from "@/session/SessionContext";
import { fakeApi } from "./fakeApi";
import { listingDetail } from "./fixtures";
import { renderWithApp, signedIn } from "./render";

function Probe() {
  const { slug } = useParams();
  const session = useSession();
  const api = useApi();
  return (
    <div>
      <p>slug:{slug}</p>
      <p>status:{session.status}</p>
      <p>staff:{String(session.isStaff)}</p>
      <p>api:{typeof api.getListing}</p>
      <Link to="/me">me</Link>
    </div>
  );
}

describe("renderWithApp", () => {
  it("defaults to signed out with a fake api at /", () => {
    renderWithApp(<Probe />);
    expect(screen.getByText("status:signedOut")).toBeTruthy();
    expect(screen.getByText("staff:false")).toBeTruthy();
    expect(screen.getByText("api:function")).toBeTruthy();
  });
  it("matches a route path, provides the session and tracks navigation", async () => {
    const api = fakeApi({ getListing: async () => listingDetail() });
    const r = renderWithApp(<Probe />, { api, route: "/systems/abc", path: "/systems/:slug", session: signedIn({ isStaff: true }) });
    expect(screen.getByText("slug:abc")).toBeTruthy();
    expect(screen.getByText("status:signedIn")).toBeTruthy();
    expect(screen.getByText("staff:true")).toBeTruthy();
    expect(r.api).toBe(api);
    expect(r.location()).toBe("/systems/abc");
    await r.user.click(screen.getByText("me"));
    expect(r.location()).toBe("/me");
  });
  it("isStaff stays false unless signed in", () => {
    const r = renderWithApp(<Probe />, { session: { status: "loading" } });
    expect(r.session.isStaff).toBe(false);
  });
});
