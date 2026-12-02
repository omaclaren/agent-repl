import test from "node:test";
import assert from "node:assert/strict";
import { attachArgs } from "../dist/attach.js";

test("attaching forces UTF-8, and inside tmux switches the client instead", () => {
	assert.deepEqual(attachArgs("pi-repl-julia", false), ["-u", "attach", "-t", "pi-repl-julia"]);
	assert.deepEqual(attachArgs("pi-repl-julia", true), ["switch-client", "-t", "pi-repl-julia"]);
	// Lean's session is view only: -r outside tmux; inside, switch-client -r would leave this client read-only, so it isn't switched.
	assert.deepEqual(attachArgs("pi-repl-lean", false, true), ["-u", "attach", "-r", "-t", "pi-repl-lean"]);
	assert.equal(attachArgs("pi-repl-lean", true, true), null);
});
