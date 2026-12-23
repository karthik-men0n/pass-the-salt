// Starts the website and the local Inngest server together. Ctrl+C stops both.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const windows = process.platform === "win32";
const env = { ...process.env, INNGEST_DEV: "1" };
const inngest = ["--ignore-scripts=false", "--yes", "inngest-cli@latest", "dev", "--no-discovery", "-u", "http://localhost:3000/api/inngest"];

const children = [
  spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", "3000"], { cwd: root, env, stdio: "inherit" }),
  windows
    ? spawn("cmd.exe", ["/d", "/s", "/c", "npx", ...inngest], { cwd: root, env, stdio: "inherit", windowsHide: true })
    : spawn("npx", inngest, { cwd: root, env, stdio: "inherit" }),
];

let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    if (windows) spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  setTimeout(() => process.exit(code), 1500);
}

for (const child of children) child.on("exit", (code) => stop(code ?? 1));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
