// Stops passwords and keys from reaching the public repo. Never prints what it finds, only where.
// Usage: node tools/secrets.mjs --staged | --push (reads what git gives a pre-push hook) | --all (every commit up to HEAD, for CI)
// A false alarm? Put "secret-scan: allow" on that line, and say why in the commit.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const RULES = [
  ["Jidka key", /\bjdk_[a-z]+_[\w-]{16,}/],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,})/],
  ["AI service key", /\bsk-[\w-]{20,}/],
  ["Stripe key", /\b(?:[sr]k_(?:live|test)|whsec)_[A-Za-z0-9]{16,}/],
  ["AWS key", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["Google key", /\bAIza[\w-]{35}/],
  ["Slack token", /\bxox[abeoprs]-[\w-]{10,}/],
  ["npm token", /\bnpm_[A-Za-z0-9]{36}/],
  ["signed token", /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ["password in a link", /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:@/"'`$<]+:[^\s@/"'`$<]{3,}@/i],
  ["authorization header", /\b(?:bearer|basic)\s+[\w+/.=-]{24,}/i],
  ["named secret", /(?:api[_-]?key|secret|token|passw(?:or)?d|private[_-]?key|client[_-]?key)["']?\s*[:=]\s*["'`]?(?=[\w+/.=-]*\d)[\w+/=-]{16,}/i],
];
const FILES = /(?:^|\/)(?:[^/]*\.env(?:\.(?!(?:example|sample)$)[^/]+)?|\.envrc|\.npmrc|\.netrc|\.mcp\.json|\.git-credentials|credentials(?:\.json)?|kubeconfig|id_(?:rsa|dsa|ecdsa|ed25519)|[^/]+\.(?:pem|key|p12|pfx|jks|keystore|kdbx))$/i;

export const checkLine = (raw, line = raw.replaceAll("\0", "")) => (line.includes("secret-scan: allow") ? [] : RULES.filter(([, re]) => re.test(line)).map(([name]) => name));
export const checkName = (path) => (FILES.test(path) ? ["file that usually holds secrets"] : []);

// Reads the output of git log or git diff and checks file names, added lines and commit messages.
export function checkPatch(patch) {
  const found = []; let file = "commit message", n = 0, inside = false, commit = "";
  const add = (names, where) => { for (const name of names) found.push(`${commit}${where}: ${name}`); };
  const lines = patch.split("\n");
  for (const [i, line] of lines.entries()) {
    if (line.startsWith("\u0001")) { commit = `${line.slice(1, 9)} `; file = "commit message"; n = 0; inside = false; }
    else if (line.startsWith("diff --git ")) { file = line.split(" b/").at(-1).replace(/"$/, ""); inside = false; if (!lines[i + 1]?.startsWith("deleted file")) add(checkName(file), file); }
    else if (/^@@+ .*\+\d+/.test(line)) { n = Number(/\+(\d+)/.exec(line)[1]) - 1; inside = true; }
    else if (inside && line.startsWith("+")) add(checkLine(line.slice(1)), `${file}:${++n}`);
    else if (!inside && file === "commit message") add(checkLine(line), file);
  }
  return [...new Set(found)];
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 30 });
const PLAIN = ["-U0", "--text", "--no-color", "--no-ext-diff", "--no-textconv", "--src-prefix=a/", "--dst-prefix=b/"]; // whatever the person's own git settings say
const LOG = ["log", "-p", "-m", ...PLAIN, "--format=%x01%H%n%w(0,1,1)%B%w(0,0,0)"], none = /^0+$/;

function main(how) {
  if (how === "--staged") return checkPatch(git("diff", "--cached", ...PLAIN));
  if (how === "--all") { if (git("rev-parse", "--is-shallow-repository").trim() === "true") throw new Error("this copy is missing history, so it can't all be checked"); return checkPatch(git(...LOG, "HEAD")); }
  if (how === "--push") return readFileSync(0, "utf8").split("\n").filter(Boolean).flatMap((l) => { const [, ours] = l.split(" "); if (none.test(ours)) return []; const tag = git("cat-file", "-t", ours).trim() === "tag" ? checkPatch(`\u0001${ours}\n${git("cat-file", "tag", ours).replace(/^/gm, " ")}`) : []; return [...tag, ...checkPatch(git(...LOG, ours, "--not", "--remotes"))]; });
  throw new Error("say --staged, --push or --all");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = main(process.argv[2]);
  if (found.length) { console.error(`STOPPED: this looks like a secret, and the repo is public.\n${found.map((f) => `  ${f}`).join("\n")}\nTake it out and try again. If it was ever pushed, replace the key too.`); process.exit(1); }
  console.log("No secrets found");
}
