// MCP server exposing pi-repl's tools (repl_start, repl_status, repl_send, repl_input, repl_history).
//
// Pi shows a tool's description to the model and adds its prompt guidelines to
// the system prompt. MCP has only the description, and some clients cap it
// (Claude Code at 2,048 characters), so general guidelines are appended to the
// description, and guidance on choosing a target and on particular runtimes
// goes with the `target` parameter.
// Tool results are pi-repl's text content; its `details` feed Pi's UI and are
// not shown to the model in Pi either. pi-repl labels recorded submissions with
// PI_REPL_AGENT_LABEL, which the server sets from the connecting client's name
// unless it is already set.
import { randomUUID } from "node:crypto";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema, type Implementation, type Tool } from "@modelcontextprotocol/sdk/types.js";
import { Compile } from "typebox/compile";
import { Value } from "typebox/value";
import { hostContext, loadPiRepl, type Level } from "./host.js";
import type { ToolDefinition } from "./pi-compat/index.js";
import { drainSettlingSends, settlingSendCount } from "./pi-repl.js";
import { forAgentRepl } from "./text.js";
import { recordActivityMode } from "./shared/repl-record-activity.js";

// What repl_status tells, and the advice to check it first, only while record reports are on:
// PI_REPL_RECORD_ACTIVITY, which follows PI_REPL_PANE_ACTIVITY when unset, as pi-repl's guidelines do.
const REPORTING = "Start or reuse a session with repl_start, choosing the runtime explicitly, then run code with repl_send. Use repl_status to check which sessions are running and what others have sent to them since you were last told, and repl_history to list a session's record entries or read one. The user can run code in a session between your turns, from a terminal or its pane, and you'd otherwise hear of it only with your next send's result, after that code has run: so if your answer or next cell depends on a session's state from an earlier turn, check repl_status for that runtime first, unless you already have a fresh observation.";
const NOT_REPORTING = "Start or reuse a session with repl_start, choosing the runtime explicitly, then run code with repl_send. Use repl_status to check which sessions are running, and repl_history to list a session's record entries or read one.";

/** The server's instructions, as the record-report setting is when the server starts. */
export function serverInstructions(mode = recordActivityMode()): string {
	return `agent-repl provides long-lived REPL sessions (Python/IPython, Julia, R, GHCi, Clojure, Ruby, Java, Octave, MATLAB, gnuplot, C++ and, experimentally, Rust (evcxr), LFortran and Lean) running in tmux. The user can watch and type into the same session from a terminal, so treat it as shared state: inspect before changing it, and do not assume variables exist.

${mode === "off" ? NOT_REPORTING : REPORTING} When an LFortran cell waits on a READ, answer it with repl_input. Stopping or restarting a session is the user's decision; they can run \`agent-repl stop <runtime>\` in a terminal. To show the user the session, suggest \`agent-repl attach <runtime>\`.

These are the same tmux sessions pi-repl uses (pi-repl-python, pi-repl-julia, ...), so other agents and Pi may be using them too. Messages from these tools can mention pi-repl's Pi commands /repl and /lab; outside Pi the same command is \`agent-repl\` in a terminal (\`/repl stop python\` is \`agent-repl stop python\`).`;
}

const TARGET_GUIDANCE = /^(?:In (?:GHCi|Clojure|Ruby|Java|LFortran|Lean)|For (?:Octave|MATLAB|C\+\+|gnuplot|LFortran|Lean))(?!\w)|\btarget='/;

// Claude Code and Codex send a display title; OpenCode sends only its name.
const CLIENT_NAMES: Record<string, string> = { opencode: "OpenCode" };

/** The name recorded for a client's submissions, e.g. "Claude Code" for claude-code. */
export function agentLabel(client: Implementation | undefined): string | undefined {
	if (!client) return undefined;
	return client.title?.trim() || CLIENT_NAMES[client.name] || client.name?.trim() || undefined;
}

// Tools that only read: they change no session and no record.
const READ_ONLY_TOOLS = new Set(["repl_status", "repl_history"]);

type JsonSchema = { properties?: Record<string, { description?: string }>; [key: string]: unknown };

export function describeTool(tool: ToolDefinition): Tool {
	const guidelines = (tool.promptGuidelines ?? []).map(forAgentRepl);
	// A JSON copy drops TypeBox's symbol-keyed metadata and leaves plain JSON Schema.
	const inputSchema = JSON.parse(JSON.stringify(tool.parameters)) as JsonSchema;
	for (const property of Object.values(inputSchema.properties ?? {})) {
		if (property.description) property.description = forAgentRepl(property.description);
	}
	const target = inputSchema.properties?.target;
	const targetGuidance = target ? guidelines.filter(line => TARGET_GUIDANCE.test(line)) : [];
	if (target && targetGuidance.length) target.description = [target.description, "", ...targetGuidance.map(line => `- ${line}`)].join("\n");
	const general = guidelines.filter(line => !targetGuidance.includes(line));
	const description = [forAgentRepl(tool.description), ...(general.length ? ["", ...general.map(line => `- ${line}`)] : [])].join("\n");
	return {
		name: tool.name,
		title: tool.label,
		description,
		inputSchema: inputSchema as Tool["inputSchema"],
		annotations: { title: tool.label, readOnlyHint: READ_ONLY_TOOLS.has(tool.name), destructiveHint: false, openWorldHint: false },
	};
}

// As Pi does before calling a tool: optional nulls dropped, TypeBox conversion
// (e.g. "5000" to 5000), then validation.
function validateArguments(tool: ToolDefinition, input: unknown): unknown {
	const args = structuredClone(input ?? {}) as Record<string, unknown>;
	const required = new Set((tool.parameters as { required?: string[] }).required ?? []);
	for (const key of Object.keys(args)) if (args[key] === null && !required.has(key)) delete args[key];
	Value.Convert(tool.parameters, args);
	const validator = Compile(tool.parameters);
	if (validator.Check(args)) return args;
	const errors = validator.Errors(args).map(error => {
		const path = error.instancePath.replace(/^\//, "").replace(/\//g, ".");
		const missing = error.keyword === "required" ? (error.params as { requiredProperties?: string[] }).requiredProperties?.[0] : undefined;
		return `  - ${missing ?? (path || "root")}: ${error.message}`;
	});
	throw new Error(`Invalid arguments for ${tool.name}:\n${errors.join("\n") || "  - unknown validation error"}`);
}

export interface McpOptions { cwd: string; version: string; log?: (message: string) => void }

export function createMcpServer({ cwd, version, log = message => process.stderr.write(`${message}\n`) }: McpOptions): Server {
	const { tools } = loadPiRepl();
	const described = [...tools.values()].map(describeTool);
	const server = new Server({ name: "agent-repl", title: "agent-repl", version }, { capabilities: { tools: {} }, instructions: serverInstructions() });
	const labelSetByUser = Boolean(process.env.PI_REPL_AGENT_LABEL?.trim());
	server.oninitialized = () => {
		const label = agentLabel(server.getClientVersion());
		if (!labelSetByUser && label) process.env.PI_REPL_AGENT_LABEL = label;
	};
	server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: described }));
	server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
		const tool = tools.get(request.params.name);
		if (!tool) return { content: [{ type: "text", text: `Unknown tool: ${request.params.name}` }], isError: true };
		const notify = (message: string, level: Level) => log(`[agent-repl ${level}] ${message}`);
		try {
			const params = validateArguments(tool, request.params.arguments);
			const result = await tool.execute(`mcp-${randomUUID()}`, params, extra.signal, undefined, hostContext(cwd, notify));
			return { content: result.content };
		} catch (error) {
			return { content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }], isError: true };
		}
	});
	return server;
}

export async function runMcpServer(options: McpOptions): Promise<void> {
	const server = createMcpServer(options);
	await server.connect(new StdioServerTransport());
	const log = options.log ?? (message => process.stderr.write(`${message}\n`));
	let closing = false;
	// A send whose code outlasted its tool call holds its session until the code finishes: exiting
	// before then would let another send take its late output. So the server waits for its sends,
	// saying so every minute. A client that kills it first (the MCP SDK's grace is about 4 s) cuts
	// that short, and the send's lease then goes stale 30 s later.
	const close = () => {
		if (closing) {
			if (settlingSendCount()) log(`agent-repl: still waiting for ${settlingSendCount()} send(s) to finish before exiting.`);
			return;
		}
		closing = true;
		void (async () => {
			await server.close().catch(() => undefined);
			if (settlingSendCount()) {
				const waiting = () => log(`agent-repl: waiting for ${settlingSendCount()} send(s) still running, so that their output is recorded and no other send takes it.`);
				waiting();
				const timer = setInterval(waiting, 60_000);
				await drainSettlingSends();
				clearInterval(timer);
			}
			process.exit(0);
		})();
	};
	process.stdin.on("end", close);
	process.on("SIGINT", close);
	process.on("SIGTERM", close);
}
