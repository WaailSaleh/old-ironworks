import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, cpSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkLine, checkName } from "../tools/secrets.mjs";

// Made up, and glued together here so this file doesn't set off the check itself.
const x = "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8", fake = { jidka: "jdk_" + "live_" + x, github: "gh" + "p_" + x, ai: "sk" + "-ant-" + x, stripe: "sk" + "_live_" + x, aws: "AKI" + "A" + "ABCDEFGH12345678", key: "-----BEGIN " + "RSA PRIVATE KEY-----", link: "https" + "://me:" + "hunter22@example.com/", named: "api_key" + ` = "${x}"`, header: "Authorization: Bear" + "er " + x };

test("secrets: keys and passwords are spotted", () => { for (const [name, s] of Object.entries(fake)) assert.ok(checkLine(`some text ${s}`).length, name); });
test("secrets: ordinary lines are left alone", () => {
  for (const s of ["const token = readToken(process.env.JIDKA_DEPLOY_TOKEN)", "id-token: write", "https://example.com/a:b", '"integrity": "sha512-' + x + x + '"', "uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1", `${fake.jidka} // secret-scan: allow`]) assert.deepEqual(checkLine(s), [], s);
  for (const s of ["src/main.js", ".env.example", ".env.sample", "data/materials/iron.json"]) assert.deepEqual(checkName(s), [], s);
  for (const s of [".env", "prod.env", ".envrc", ".env.local", "deploy/id_rsa", "certs/site.pem", ".mcp.json", ".npmrc"]) assert.ok(checkName(s).length, s);
});

test("secrets: the hooks stop a real commit and a real push, without printing the key", () => {
  const root = fileURLToPath(new URL("..", import.meta.url)), box = mkdtempSync(join(tmpdir(), "hooks-")), dir = join(box, "work"), env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { cwd: dir, env, encoding: "utf8" });
  const works = (...a) => { const r = git(...a); assert.equal(r.status, 0, r.stderr); }, stops = (...a) => { const r = git(...a), out = r.stdout + r.stderr; assert.notEqual(r.status, 0, `git ${a[0]} went through`); assert.match(out, /STOPPED/); assert.ok(!out.includes(x), "the key was printed"); };
  try {
    mkdirSync(join(dir, "tools"), { recursive: true }); cpSync(join(root, "tools/secrets.mjs"), join(dir, "tools/secrets.mjs")); cpSync(join(root, ".githooks"), join(dir, ".githooks"), { recursive: true });
    execFileSync("git", ["init", "-q", "--bare", join(box, "remote.git")], { env }); works("init", "-q", "-b", "main"); works("config", "core.hooksPath", ".githooks"); works("remote", "add", "origin", join(box, "remote.git"));
    works("add", "-A"); works("commit", "-qm", "clean"); works("push", "-q", "origin", "main");
    writeFileSync(join(dir, "notes.txt"), `hello\n${fake.jidka}\n`); works("add", "-A"); stops("commit", "-qm", "oops");
    works("commit", "-qnm", "sneaked past the first hook"); stops("push", "-q", "origin", "main");
    rmSync(join(dir, "notes.txt")); works("add", "-A"); works("commit", "-qm", "deleted later, but still in history"); stops("push", "-q", "origin", "main");
    works("reset", "-q", "--hard", "origin/main"); works("commit", "-q", "--allow-empty", "-m", `the key is ${fake.jidka}`); stops("push", "-q", "origin", "main");
    for (const trick of ["@@ odd", "@@ -1 +1 @@", "diff --git a/x b/x"]) { works("reset", "-q", "--hard", "origin/main"); works("commit", "-q", "--allow-empty", "-m", `a title\n\n${trick}\n${fake.github}`); stops("push", "-q", "origin", "main"); }
    works("reset", "-q", "--hard", "origin/main"); works("tag", "-a", "v1", "-m", fake.github); stops("push", "-q", "origin", "v1"); works("tag", "-d", "v1");
    works("config", "diff.noprefix", "true"); writeFileSync(join(dir, "wide.txt"), Buffer.from(fake.github, "utf16le")); works("add", "-A"); stops("commit", "-qm", "utf-16");
    works("reset", "-q", "--hard", "origin/main"); writeFileSync(join(dir, ".env"), "A=1\n"); works("add", "-A"); stops("commit", "-qm", "oops"); works("commit", "-qnm", "add"); rmSync(join(dir, ".env")); works("add", "-A"); works("commit", "-qm", "remove"); stops("push", "-q", "origin", "main");
    works("reset", "-q", "--hard", "origin/main"); works("commit", "-q", "--allow-empty", "-m", "clean again\n\n@@ odd but harmless"); assert.match(execFileSync("node", ["tools/secrets.mjs", "--all"], { cwd: dir, env, encoding: "utf8" }), /No secrets/); works("push", "-q", "origin", "main");
  } finally { rmSync(box, { recursive: true, force: true }); }
});
