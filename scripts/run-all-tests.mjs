import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const backendOnly = process.argv.includes("--backend-only");
const pyWin = path.join(root, "backend", ".venv", "Scripts", "python.exe");
const pyUnix = path.join(root, "backend", ".venv", "bin", "python");
const pythonBin = fs.existsSync(pyWin) ? pyWin : fs.existsSync(pyUnix) ? pyUnix : "python";
const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";

function run(label, cmd, args, cwd, extraEnv = {}) {
  console.log(`\n=== ${label} ===`);
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32" && cmd.endsWith(".cmd"),
    env: { ...process.env, ...extraEnv },
  });
  if (res.status !== 0) {
    console.error(`FAILED: ${label} (exit ${res.status})`);
    process.exit(res.status || 1);
  }
}

run(
  "Backend Django Test Suite",
  pythonBin,
  ["manage.py", "test", "tests_api", "users", "tickets", "notifications", "assets", "feed", "--verbosity=1"],
  path.join(root, "backend"),
  { USE_SQLITE: process.env.USE_SQLITE || "True" }
);

if (!backendOnly) {
  run("Frontend Vitest Component Tests", npmBin, ["test"], path.join(root, "Frontend"));
  run("Marketing Website SEO & Form Tests", npmBin, ["test"], path.join(root, "External"));
}

console.log("\nALL TEST SUITES PASSED.");
