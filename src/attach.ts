/**
 * The tmux arguments that show a session in this terminal, or null when it can't be shown here: a view-only
 * session from inside tmux, since switch-client's -r would toggle this client's own read-only flag, which
 * stays after it switches back.
 */
export function attachArgs(sessionName: string, insideTmux: boolean, readOnly = false): string[] | null {
	if (insideTmux && readOnly) return null;
	// Inside tmux, switch this client to the session instead of nesting tmux.
	// Otherwise -u: without a UTF-8 locale (LANG is unset in some terminals),
	// a new client draws non-ASCII output such as λ or é as underscores.
	return insideTmux ? ["switch-client", "-t", sessionName] : ["-u", "attach", ...(readOnly ? ["-r"] : []), "-t", sessionName];
}
