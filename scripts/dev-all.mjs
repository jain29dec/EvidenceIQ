import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

const admin = spawn(npmCmd, ["--prefix", "apps/platform-admin", "run", "dev"], {
  stdio: "inherit",
  shell: isWin,
});

const pub = spawn(npmCmd, ["run", "dev:public"], {
  stdio: "inherit",
  shell: isWin,
});

const shutdown = () => {
  admin.kill();
  pub.kill();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
