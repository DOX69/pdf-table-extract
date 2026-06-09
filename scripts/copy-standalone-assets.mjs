import { cp, mkdir, stat } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const standaloneDir = path.join(root, ".next", "standalone");

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

if (await exists(standaloneDir)) {
  const publicDir = path.join(root, "public");
  const staticDir = path.join(root, ".next", "static");
  const standaloneNextDir = path.join(standaloneDir, ".next");

  if (await exists(publicDir)) {
    await cp(publicDir, path.join(standaloneDir, "public"), { recursive: true });
  }

  if (await exists(staticDir)) {
    await mkdir(standaloneNextDir, { recursive: true });
    await cp(staticDir, path.join(standaloneNextDir, "static"), { recursive: true });
  }
}
