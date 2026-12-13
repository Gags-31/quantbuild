// Starts the Next.js dev server detached so it keeps running after this script exits.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const cwd = process.cwd();
const logPath = path.join(cwd, "dev.log");
const fd = fs.openSync(logPath, "a");

fs.writeFileSync(logPath, `\n--- StudSmartDude dev server starting ${new Date().toISOString()} ---\n`);

const nextBin = path.join(cwd, "node_modules", "next", "dist", "bin", "next");

const child = spawn(process.execPath, [nextBin, "dev", "-p", "3000"], {
  cwd,
  detached: true,
  stdio: ["ignore", fd, fd],
  shell: false,
});

child.on("error", (err) => {
  fs.appendFileSync(logPath, `spawn error: ${err.message}\n`);
});

child.unref();
console.log(`dev server starting (pid ${child.pid}); logs -> ${logPath}`);
