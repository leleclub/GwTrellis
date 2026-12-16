#!/usr/bin/env node

import { runCli } from "../src/index.mjs";

runCli(process.argv.slice(2))
  .then((code) => {
    if (typeof code === "number" && code !== 0) {
      process.exitCode = code;
    }
  })
  .catch((err) => {
    process.stderr.write(`[ERROR] ${err.message}\n`);
    process.exitCode = 1;
  });
