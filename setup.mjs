import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { execSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
if (Number(process.versions.node.split(".")[0]) < 22)
  throw Error("Install Node.js 24 first.");
if (!existsSync("backend/.env")) {
  const example = readFileSync("backend/.env.example", "utf8");
  writeFileSync(
    "backend/.env",
    example.replace(
      "JWT_SECRET=",
      "JWT_SECRET=" + randomBytes(32).toString("hex"),
    ),
    { mode: 0o600 },
  );
}
for (const cwd of ["backend", "frontend"]) {
  if (!existsSync(cwd + "/node_modules"))
    execSync("npm ci", { cwd, stdio: "inherit" });
}
if (process.argv.includes("--setup-only")) process.exit(0);
const api = spawn(process.execPath, ["index.js"], {
  cwd: "backend",
  stdio: "inherit",
});
const ui = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "--strictPort", "--open"],
  { cwd: "frontend", stdio: "inherit" },
);
function stop() {
  api.kill();
  ui.kill();
}
api.on("exit", (code) => {
  if (code) console.error("Check backend/.env and your MongoDB connection.");
  ui.kill();
});
ui.on("exit", () => api.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
