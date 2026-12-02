// End to end: agent-repl's own paths into the Lean session (the command line, the shortcut, and the MCP
// server), with a fake `lake` and the fake REPL that pi-repl's tests use. Its own tmux server, temporary
// directory and HOME, as in record-activity.test.mjs, so nothing of yours is read or written.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const shortcut = fileURLToPath(new URL("../dist/bin/agent-repl-lean.js", import.meta.url));
const fakeRepl = fileURLToPath(new URL("./upstream/helpers/fake-lean-repl.js", import.meta.url));
const skip = process.platform === "win32" || spawnSync("tmux", ["-V"]).status !== 0 ? "tmux is required" : false;
const quote = text => `'${text.replace(/'/g, `'"'"'`)}'`;

let root, socketRoot, project, elsewhere, env;
const clients = [];

before(() => {
	if (skip) return;
	root = realpathSync(mkdtempSync(join(tmpdir(), "agent-repl-lean-")));
	project = join(root, "project");
	elsewhere = join(root, "elsewhere");
	const home = join(root, "home"), bin = join(root, "bin"), replBin = join(root, "repl-bin");
	for (const dir of [project, elsewhere, home, bin, replBin]) mkdirSync(dir);
	writeFileSync(join(project, "lakefile.toml"), 'name = "demo"\n');
	writeFileSync(join(project, "lean-toolchain"), "leanprover/lean4:v4.37.0-rc1\n");
	writeFileSync(join(project, "lake-manifest.json"), JSON.stringify({ name: "demo", packages: [] }));
	writeFileSync(join(replBin, "repl"), `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(fakeRepl)} "$@"\n`, { mode: 0o700 });
	writeFileSync(join(bin, "lake"), `#!/bin/sh\nif [ "$1" = env ]; then shift; LEAN_PATH=/fake/lib; PATH=${quote(replBin)}:$PATH; export LEAN_PATH PATH; exec "$@"; fi\nexit 1\n`, { mode: 0o700 });
	writeFileSync(join(home, ".profile"), `export PATH=${quote(`${bin}:${process.env.PATH}`)}\n`);
	socketRoot = mkdtempSync("/tmp/ar-");
	env = { ...process.env, HOME: home, SHELL: "/bin/sh", PATH: `${bin}:${process.env.PATH}`, TMPDIR: root,
		TMUX_TMPDIR: socketRoot, PI_REPL_CONTROL_ROOT: join(root, "controls"), PI_REPL_USER_NAME: "Ada" };
	for (const key of ["TMUX", "TMUX_PANE", "PI_REPL_LEAN_REPL", "PI_REPL_LEAN_IMPORTS", "XDG_CONFIG_HOME", "PI_REPL_PANE_ACTIVITY", "PI_REPL_RECORD_ACTIVITY", "PI_REPL_AGENT_LABEL"]) delete env[key];
});

after(async () => {
	if (skip) return;
	for (const client of clients) await client.close().catch(() => {});
	spawnSync(process.execPath, [cli, "stop", "lean"], { cwd: project, env, encoding: "utf8", timeout: 30000 });
	spawnSync("tmux", ["kill-server"], { env, stdio: "ignore" });
	rmSync(root, { recursive: true, force: true });
	rmSync(socketRoot, { recursive: true, force: true });
});

const run = (args, cwd = project) => spawnSync(process.execPath, [cli, ...args], { cwd, env, encoding: "utf8", timeout: 60000 });
const text = result => result.content.map(part => part.text).join("\n");

test("agent-repl lean starts the session; agent-repl-lean sends from the project, and only from there", { skip, timeout: 90000 }, () => {
	const started = run(["lean", "-d"]);
	assert.equal(started.status, 0, started.stderr);
	assert.match(started.stdout + started.stderr, /Started the shared Lean session: pi-repl-lean\nProject: .*project\n/);
	const sent = spawnSync(process.execPath, [shortcut, "#check Nat\n#eval 2 + 2"], { cwd: project, env, encoding: "utf8", timeout: 60000 });
	assert.equal(sent.status, 0, sent.stderr);
	assert.match(sent.stdout, /\/repl send to pi-repl-lean|agent-repl send to pi-repl-lean/);
	assert.match(sent.stdout, /1:0 info: Nat : Type\n2:0 info: 4/);
	const refused = run(["send", "lean", "-c", "#check Nat"], elsewhere);
	assert.notEqual(refused.status, 0);
	assert.match(refused.stdout + refused.stderr, /The Lean session belongs to the project .*project, and .*elsewhere isn't in a Lean project; the cell wasn't sent/);
	assert.match(run(["send", "lean", "--notice", "5", "-c", "#check Nat"]).stderr, /--notice and --lease-wait are for the pane runtimes, not Lean/);
});

test("an agent's repl_send to lean is told of the person's cell, and attach is view only", { skip, timeout: 90000 }, async () => {
	const client = new Client({ name: "claude-code", title: "Claude Code", version: "0" });
	await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "mcp"], cwd: project, env, stderr: "pipe" }));
	clients.push(client);
	const result = text(await client.callTool({ name: "repl_send", arguments: { code: "def f := 1", target: "lean" } }));
	assert.match(result, /^Recorded REPL activity[\s\S]*· Ada · via terminal · captured · [\s\S]*#check Nat/);
	assert.match(result, /Lean kept the cell: later cells see what it declared\.\nRecorded as entry pi-repl:tool:/);
	const status = text(await client.callTool({ name: "repl_status", arguments: { target: "lean" } }));
	assert.match(status, /Shared Lean session: pi-repl-lean\.[\s\S]*Watch it \(view only\): tmux attach -r -t pi-repl-lean/);
	const attach = run(["attach", "lean"]);
	assert.match(attach.stdout + attach.stderr, /tmux attach -r -t pi-repl-lean/);
	const stopped = run(["stop", "lean"]);
	assert.equal(stopped.status, 0, stopped.stderr);
	assert.match(stopped.stdout + stopped.stderr, /Stopped the shared Lean session: pi-repl-lean\./);
});
