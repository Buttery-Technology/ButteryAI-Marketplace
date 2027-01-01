import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), "utf8");
const deploy = read(".github/workflows/deploy.yml");

describe("deploy.yml", () => {
  it("runs on push to main, every 15 minutes and on demand", () => {
    expect(deploy).toMatch(/push:\s*\n\s+branches:\s*\[main\]/);
    expect(deploy).toContain('cron: "*/15 * * * *"');
    expect(deploy).toContain("workflow_dispatch");
  });
  it("builds the prerendered site against the production API", () => {
    expect(deploy).toContain("npm run build:site");
    expect(deploy).toContain("VITE_API_URL: https://server.butteryai.com/api");
    expect(deploy).toContain("VITE_APP_HANDLER_LIVE: ${{ vars.APP_HANDLER_LIVE }}");
  });
  it("deploys through the Pages actions with the permissions they need", () => {
    expect(deploy).toContain("actions/configure-pages@v4");
    expect(deploy).toContain("actions/upload-pages-artifact@v3");
    expect(deploy).toContain("actions/deploy-pages@v4");
    expect(deploy).toMatch(/permissions:[\s\S]*pages: write/);
    expect(deploy).toMatch(/permissions:[\s\S]*id-token: write/);
    expect(deploy).toMatch(/needs: build/);
    expect(deploy).toMatch(/name: github-pages/);
  });
  it("queues deploys instead of cancelling one that is running", () => {
    expect(deploy).toMatch(/concurrency:\s*\n\s+group: pages\s*\n\s+cancel-in-progress: false/);
  });
  it("gives both jobs a 15 minute timeout", () => {
    expect(deploy).toMatch(/^ {2}build:\n {4}runs-on: ubuntu-latest\n {4}timeout-minutes: 15$/m);
    expect(deploy).toMatch(/^ {2}deploy:\n {4}needs: build\n {4}runs-on: ubuntu-latest\n {4}timeout-minutes: 15$/m);
    expect(deploy.match(/timeout-minutes:/g)).toHaveLength(2);
  });
  it("never touches staging and never restores a cache", () => {
    expect(deploy).not.toContain("staging");
    expect(deploy).not.toContain("actions/cache");
    expect(deploy).not.toMatch(/^\s+cache:/m);
  });
  it("uses the same Node as CI", () => {
    const nodeOf = (src: string) => /node-version:\s*(\S+)/.exec(src)?.[1];
    expect(nodeOf(deploy)).toBeDefined();
    expect(nodeOf(deploy)).toBe(nodeOf(read(".github/workflows/ci.yml")));
  });
});
