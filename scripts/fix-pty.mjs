// node-pty ships spawn-helper without the execute bit on macOS → "posix_spawnp failed". Fix it after install.
import fs from "node:fs";
import path from "node:path";
const base = path.resolve("node_modules/node-pty/prebuilds");
if (fs.existsSync(base)) {
  for (const dir of fs.readdirSync(base)) {
    const p = path.join(base, dir, "spawn-helper");
    if (fs.existsSync(p)) fs.chmodSync(p, 0o755);
  }
}
