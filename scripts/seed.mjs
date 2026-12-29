import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SEED_DIR = new URL("./seed/", import.meta.url);
const SESSION_ENV = "MARKETPLACE_SEED_SESSION";
const HANDLE = "buttery_team";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const USAGE = `Usage: node scripts/seed.mjs --base <apiRoot> [--dry-run]

  --base     API root, for example https://example.com/api (required, no default)
  --dry-run  read the current state and print the plan; write nothing

Set ${SESSION_ENV} to the SESSION_ID cookie value of a staff account.`;

const fail = (message, code = 1) => {
  console.error(message);
  process.exitCode = code;
};

function parseArgs(argv) {
  const args = { base: undefined, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--base") args.base = argv[++i];
    else if (arg.startsWith("--base=")) args.base = arg.slice("--base=".length);
    else return { error: `Unknown argument: ${arg}` };
  }
  if (!args.base) return { error: "--base is required" };
  let url;
  try {
    url = new URL(args.base);
  } catch {
    return { error: "--base is not a URL" };
  }
  if (url.username || url.password) return { error: "--base must not contain credentials" };
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname))) {
    return { error: "--base must be https, or http on localhost" };
  }
  return { base: args.base.replace(/\/+$/, ""), dryRun: args.dryRun };
}

const readJson = (name) => JSON.parse(readFileSync(new URL(name, SEED_DIR), "utf8"));

const statusOf = (error) => (error && typeof error === "object" && "status" in error ? error.status : undefined);

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.error) return fail(`${parsed.error}\n\n${USAGE}`, 2);
  const { base, dryRun } = parsed;

  const session = process.env[SESSION_ENV];
  if (!session) return fail(`${SESSION_ENV} is not set.\n\n${USAGE}`, 2);
  if (!/^[^\s;,\u0000-\u001F\u007F]+$/.test(session)) return fail(`${SESSION_ENV} does not look like a cookie value.`, 2);

  const server = await createServer({
    root: ROOT,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });

  try {
    const { createClient } = await server.ssrLoadModule("/src/api/client.ts");
    const { makeApi } = await server.ssrLoadModule("/src/api/marketplace.ts");
    const { loadSession } = await server.ssrLoadModule("/src/session/session.ts");
    const { SEED_ORDER, PROFILE_KEY, planSeed, runSeed } = await server.ssrLoadModule("/src/seed/plan.ts");
    const { validateSeed } = await server.ssrLoadModule("/src/seed/validate.ts");

    const profile = readJson("profile.json");
    const files = SEED_ORDER.map((slug) => ({ file: `${slug}.json`, listing: readJson(`${slug}.json`).listing }));

    const problems = validateSeed(files);
    if (problems.length > 0) return fail(`Seed files have problems:\n${problems.map((p) => `  ${p}`).join("\n")}`);

    const fetchWithSession = (input, init = {}) =>
      fetch(input, {
        ...init,
        redirect: "manual",
        signal: AbortSignal.timeout(30_000),
        headers: { ...init.headers, Cookie: `SESSION_ID=${session}` },
      });
    const client = createClient({ apiRoot: base, fetchFn: fetchWithSession });
    const api = makeApi(client);

    console.log(`base      ${base}${dryRun ? "  (dry run)" : ""}`);

    const state = await loadSession({ client, api });
    if (state.status !== "signedIn") {
      return fail("Could not confirm a signed-in session. The cookie value may be wrong or expired, or the API is unreachable.");
    }
    if (!state.isStaff) return fail("The session is not a staff account.");
    console.log("session   signed in, staff");

    const existing = {};
    if (state.profile) {
      if (state.profile.handle !== HANDLE) {
        return fail(`This account already has the handle ${state.profile.handle}. Use the Buttery team account.`);
      }
      existing[PROFILE_KEY] = { id: state.profile.id, status: state.profile.status ?? "active" };
    } else {
      const taken = await api.getProfile(HANDLE).then(
        () => true,
        (error) => {
          if (statusOf(error) === 404) return false;
          throw error;
        },
      );
      if (taken) return fail(`The handle ${HANDLE} belongs to a different account.`);
    }
    console.log(`profile   ${HANDLE}  ${existing[PROFILE_KEY] ? "exists" : "missing"}`);

    const seen = new Set();
    for (const { listing } of files) {
      for (const node of listing.manifest.nodes) {
        const key = `${node.provider}/${node.model}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const page = await api.listModels({ provider: node.provider, modelId: node.model });
        const match = page.items.find((m) => m.modelId.toLowerCase() === node.model.toLowerCase());
        if (!match) return fail(`model ${key} is not in the catalog. Nothing was written.`);
        console.log(`model     ${key}  in catalog`);
      }
    }

    for (const { listing } of files) {
      try {
        const found = await api.getListing(listing.slug);
        existing[listing.slug] = { id: found.id, status: found.status };
      } catch (error) {
        if (statusOf(error) === 410) existing[listing.slug] = { id: "", status: "removed" };
        else if (statusOf(error) !== 404) throw error;
      }
    }
    for (const { listing } of files) {
      const found = existing[listing.slug];
      if (found && found.status !== "public" && found.status !== "inReview") {
        console.log(`leave     ${listing.slug}  status ${found.status}, left alone`);
      }
    }

    const steps = planSeed(files, existing);
    const count = (kind) => steps.filter((s) => s.kind === kind).length;
    const summary = `${count("profile")} profile, ${count("create")} create, ${count("approve")} approve`;

    if (dryRun) {
      for (const step of steps) {
        if (step.kind === "profile") console.log(`plan      profile  ${HANDLE}`);
        else if (step.kind === "create") console.log(`plan      create   ${step.file.listing.slug}`);
        else console.log(`plan      approve  ${step.slug}`);
      }
      console.log(`dry run   ${summary}. Each create is followed by one approve only if the server answers inReview. Nothing was written.`);
      return;
    }

    if (steps.length === 0) {
      console.log("nothing to do");
      return;
    }
    const result = await runSeed(steps, api, { profile, existing, log: (line) => console.log(line) });
    console.log(
      `done      profile ${result.profile}, created ${result.created}, approved ${result.approved}, already public ${result.alreadyPublic}, dropped fields ${result.dropped}`,
    );
  } catch (error) {
    const status = statusOf(error);
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    const detail = status === 0 ? "could not reach the API" : [status, code, error instanceof Error ? error.message : undefined].filter(Boolean).join(" ");
    fail(`stopped    ${detail}`);
  } finally {
    await server.close();
  }
}

await main();
