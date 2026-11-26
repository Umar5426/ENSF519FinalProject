import { spawn } from "node:child_process";
const portIndex = process.argv.indexOf("--port");
const port =
  portIndex >= 0 ? process.argv[portIndex + 1] : process.env.PORT || "3000";
const children = [
  spawn(
    "python",
    [
      "-m",
      "uvicorn",
      "backend.main:app",
      "--host",
      "127.0.0.1",
      "--port",
      "8000",
    ],
    { stdio: "inherit", env: process.env },
  ),
  spawn(
    "node",
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--webpack",
      "--hostname",
      "0.0.0.0",
      "--port",
      port,
    ],
    { stdio: "inherit", env: process.env },
  ),
];
let closing = false;
function stop(code = 0) {
  if (closing) return;
  closing = true;
  children.forEach((c) => c.kill("SIGTERM"));
  process.exitCode = code;
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
children.forEach((c) => c.on("exit", (code) => stop(code || 0)));
