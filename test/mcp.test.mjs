import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { loadPiRepl } from "../dist/host.js";
import { agentLabel, createMcpServer } from "../dist/mcp.js";
import { forAgentRepl } from "../dist/text.js";

async function connect(clientInfo = { name: "test", version: "0" }) {
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
	const server = createMcpServer({ cwd: process.cwd(), version: "0.0.0-test", log: () => {} });
	const client = new Client(clientInfo);
	await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
	return { client, close: () => Promise.all([client.close(), server.close()]) };
}

test("lists pi-repl's five tools with its descriptions and guidelines", async (t) => {
	const { client, close } = await connect();
	t.after(close);
	const { tools } = await client.listTools();
	assert.deepEqual(tools.map(tool => tool.name).sort(), ["repl_history", "repl_input", "repl_send", "repl_start", "repl_status"]);
	const instructions = client.getInstructions();
	// Claude Code caps tool descriptions and server instructions at 2,048 characters.
	assert.ok(instructions.length <= 2048);
	for (const tool of tools) {
		const source = loadPiRepl().tools.get(tool.name);
		assert.ok(tool.description.length <= 2048, `${tool.name} description is ${tool.description.length} characters`);
		assert.ok(tool.description.startsWith(forAgentRepl(source.description)));
		assert.deepEqual(tool.inputSchema.required, source.parameters.required);
		assert.deepEqual(Object.keys(tool.inputSchema.properties), Object.keys(source.parameters.properties));
		// Every guideline appears once, in the description or with the target parameter.
		const where = [tool.description, tool.inputSchema.properties.target?.description ?? ""].join("\n");
		for (const guideline of source.promptGuidelines) {
			assert.equal(where.split(`- ${forAgentRepl(guideline)}`).length - 1, 1, guideline.slice(0, 60));
		}
		assert.doesNotMatch(JSON.stringify(tool), /(^|[\s"'`(])\/(repl|lab)\b/, `${tool.name} still mentions a Pi command`);
	}
	const send = tools.find(tool => tool.name === "repl_send");
	assert.match(send.inputSchema.properties.target.description, /target='julia'/);
	assert.match(send.inputSchema.properties.target.description, /For C\+\+ use target='cpp'/);
	assert.match(send.inputSchema.properties.target.description, /For LFortran use target='lfortran'[\s\S]*- In LFortran, a runtime error/);
	assert.match(send.inputSchema.properties.target.description, /For Lean use target='lean'[\s\S]*- In Lean, a cell with an error keeps nothing/);
	assert.doesNotMatch(send.description, /For Lean use target='lean'/, "Lean's guidance goes with the target, not the description");
	assert.deepEqual(send.inputSchema.properties.echoMode.enum, ["off", "summary", "full"]);
	assert.equal(tools.find(tool => tool.name === "repl_status").annotations.readOnlyHint, true);
});

test("invalid arguments are reported as tool errors without running anything", async (t) => {
	const { client, close } = await connect();
	t.after(close);
	const missing = await client.callTool({ name: "repl_send", arguments: {} });
	assert.equal(missing.isError, true);
	assert.match(missing.content[0].text, /Invalid arguments for repl_send:\n {2}- code:/);
	const runtime = await client.callTool({ name: "repl_start", arguments: { runtime: "cobol" } });
	assert.equal(runtime.isError, true);
	assert.match(runtime.content[0].text, /runtime/);
	const unknown = await client.callTool({ name: "repl_reset", arguments: {} });
	assert.equal(unknown.isError, true);
});

test("submissions are labelled with the connecting agent's name unless PI_REPL_AGENT_LABEL is set", async (t) => {
	assert.equal(agentLabel({ name: "claude-code", title: "Claude Code", version: "2" }), "Claude Code");
	assert.equal(agentLabel({ name: "codex-mcp-client", title: "Codex", version: "0" }), "Codex");
	assert.equal(agentLabel({ name: "opencode", version: "1" }), "OpenCode");
	assert.equal(agentLabel({ name: "some-agent", version: "1" }), "some-agent");

	const original = process.env.PI_REPL_AGENT_LABEL;
	t.after(() => {
		if (original === undefined) delete process.env.PI_REPL_AGENT_LABEL;
		else process.env.PI_REPL_AGENT_LABEL = original;
	});
	delete process.env.PI_REPL_AGENT_LABEL;
	const first = await connect({ name: "claude-code", title: "Claude Code", version: "2" });
	await first.client.listTools(); // after the initialized notification
	assert.equal(process.env.PI_REPL_AGENT_LABEL, "Claude Code");
	await first.close();

	process.env.PI_REPL_AGENT_LABEL = "My label";
	const second = await connect({ name: "opencode", version: "1" });
	await second.client.listTools();
	assert.equal(process.env.PI_REPL_AGENT_LABEL, "My label");
	await second.close();
});
