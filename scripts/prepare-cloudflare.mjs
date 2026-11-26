import { mkdir, copyFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const destination = resolve(root, ".cloudflare/source");
await mkdir(resolve(destination, "backend"), { recursive: true });
await copyFile(resolve(root, "worker.py"), resolve(destination, "worker.py"));
for (const file of ["__init__.py", "main.py", "models.py", "runtime.py", "security.py"]) {
  await copyFile(resolve(root, "backend", file), resolve(destination, "backend", file));
}
console.log("Prepared Python API source for Cloudflare.");
