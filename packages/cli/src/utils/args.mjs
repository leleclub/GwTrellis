/**
 * Parse CLI arguments using declarative option definitions and short aliases.
 */
export function parseCliArgs(argv, options = {}) {
  const valueFlags = new Set(options.valueFlags ?? []);
  const booleanFlags = new Set(options.booleanFlags ?? []);
  const aliases = options.aliases ?? {};

  const flags = {};
  const positionals = [];

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--") {
      positionals.push(...argv.slice(i + 1));
      break;
    }

    if (token.startsWith("--")) {
      const eqIndex = token.indexOf("=");
      if (eqIndex !== -1) {
        const key = token.slice(2, eqIndex);
        const val = token.slice(eqIndex + 1);
        flags[key] = val;
        continue;
      }

      const key = token.slice(2);
      if (booleanFlags.has(key)) {
        flags[key] = true;
      } else if (valueFlags.has(key)) {
        if (i + 1 >= argv.length) {
          throw new Error(`选项 --${key} 缺少参数值`);
        }
        flags[key] = argv[++i];
      } else {
        throw new Error(`未知选项: --${key}`);
      }
      continue;
    }

    if (token.startsWith("-") && token.length === 2) {
      const shortKey = token.slice(1);
      const mapped = aliases[shortKey];
      if (!mapped) {
        throw new Error(`未知短选项: ${token}`);
      }
      if (booleanFlags.has(mapped)) {
        flags[mapped] = true;
      } else if (valueFlags.has(mapped)) {
        if (i + 1 >= argv.length) {
          throw new Error(`选项 ${token} 缺少参数值`);
        }
        flags[mapped] = argv[++i];
      }
      continue;
    }

    positionals.push(token);
  }

  return { flags, positionals };
}

/**
 * Split a comma-separated option string into trimmed non-empty tokens.
 */
export function splitCsvOption(value) {
  if (!value) {
    return [];
  }
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
