# Changelog

All notable changes to `agent-repl` are documented here.

## [Unreleased]

## [0.10.0] — 2026-12-02

### Added
- Generated from pi-repl 0.16.0. An experimental Lean runtime, `lean`: a shared Lean session in a Lean project, run by pi-repl's helper with [leanprover-community/repl](https://github.com/leanprover-community/repl), with the project's imports, such as Mathlib, loaded once and kept. `agent-repl lean` starts it and attaches view only; `agent-repl send lean` and the new shortcut `agent-repl-lean` send cells from inside the project; `agent-repl status|export|stop lean`; and the MCP tools take `lean`. A cell Lean reports an error for keeps nothing, so it can be fixed and sent again. The start installs, fetches and builds nothing: it runs the project's installed toolchain's own Lake, and only once the project's dependencies are checked out. `PI_REPL_LEAN_REPL` names the REPL and `PI_REPL_LEAN_IMPORTS` the imports. See [Lean](README.md#lean-experimental).

## [0.9.0] — 2026-12-02

### Added
- Generated from pi-repl 0.15.0. `repl_status` results tell the agent of other clients' new record entries, as `repl_send` results do: your `agent-repl send` cells and others' sends, for the session asked about, or in the overview, the sessions the agent has started or sent to. They count as told in the same way, so the next send doesn't repeat them. Asking about a session doesn't add it to those.
- While record reports are on, the server's instructions and `repl_status`'s guidelines ask the agent to check `repl_status` for a runtime before an answer or cell that depends on that session's state from an earlier turn. With `PI_REPL_RECORD_ACTIVITY=off`, or `PI_REPL_PANE_ACTIVITY=off` with it unset, they don't say `repl_status` tells of others' entries, since it doesn't then. A cell you send from a terminal or type into the pane between turns otherwise reaches the agent only with its next send's result, after that send's code has run. The README says so under [What others send](README.md#what-others-send), and that sending a cell with the agent's own shell escape, such as `!agent-repl-py` in Claude Code, puts it in the conversation straight away.

### Changed
- The status notice says that other clients' record entries go to the agent with its status checks as well as its sends.
- A `repl_status` result is limited as a whole to 2,000 lines or 50 KiB, as a `repl_send` result is, with the whole of it saved to a private file when longer. Before, only LFortran's status was limited.

### Fixed
- A `repl_send` or `repl_input` whose result can't be put together, as when a long result can't be saved to its file, no longer holds back the entries its report held from later reports. They count as not told, and the next report offers them again.

## [0.8.0] — 2026-11-19

### Added
- Generated from pi-repl 0.14.0. `PI_REPL_PYTHON` sets the command that starts the Python session, such as a project's `.venv/bin/python` or `uv run python`. It runs through your login shell, as `python` does, and IPython starts as the same command with `-m IPython`. `PI_REPL_JULIA` does the same for Julia, such as `julia --project=@.`, and `PI_REPL_LFORTRAN` is the absolute path of the `lfortran` binary for a new LFortran session, so a build of LFortran's `main` needn't be on your PATH. What the agent is told names the setting, not its command, since a command can carry a credential. See [Choosing the interpreter](README.md#choosing-the-interpreter).

### Changed
- The Python session starts `python3` when there's no `python`, as on Debian and Ubuntu, which have only `python3` unless you install `python-is-python3`. This needs a POSIX login shell, such as bash or zsh; with fish or another shell the session starts `python` as before.

### Fixed
- The README's example of the echo setting, `claude mcp add --scope user -e PI_REPL_ECHO_MODE=off agent-repl -- agent-repl mcp`, failed: Claude Code's `-e` takes every word after it up to `--`, so it read `agent-repl` as another variable. The server's name now comes before `-e`.

## [0.7.1] — 2026-11-17

### Added
- Generated from pi-repl 0.13.1. Cells you run at LFortran's own prompt are recorded in the session's clean record, under your name, so the agent is told of them in its `repl_send` and `repl_input` results, and `agent-repl export lfortran` includes them. pi-repl's helper sees them on the kernel's broadcast to its clients, so it's best effort: an entry is `captured` once the kernel goes idle for the cell, which doesn't say the cell succeeded or that its output is whole. Any other client connected to the kernel is recorded the same way. See [LFortran](README.md#lfortran-experimental).

### Changed
- The README no longer says your LFortran prompt shows the agent's cells only when you next press Enter: LFortran fixed that on 29 Oct.

### Fixed
- `agent-repl stop lfortran` refused, keeping the session's folder, when one of your processes it had to check couldn't be read for a moment, as an app that's just starting can't. It now reads it again, up to three more times, before refusing, and names the program (pi-repl 0.13.1).
- When `agent-repl send rust` was refused because evcxr wasn't at an empty prompt, the message said "Nothing was sent:" twice (pi-repl 0.13.1).

## [0.7.0] — 2026-11-13

### Added
- Generated from pi-repl 0.13.0. An experimental Rust runtime, `rust`: evcxr's own REPL (`evcxr`) in the `pi-repl-rust` session, with the shortcut `agent-repl-rs`. Each cell is pasted whole at evcxr's prompt, under a `// pi-repl <id>` comment line, and only when evcxr is waiting at an empty prompt; otherwise nothing is sent and the result says why. evcxr runs with a private settings folder holding copies of your startup files and history, which `agent-repl stop rust` removes. Tested with evcxr 0.22.0 and evcxr's `main` on ARM64 macOS.

## [0.6.1] — 2026-11-11

### Fixed
- Generated from pi-repl 0.12.2. A Python cell's output no longer starts with the `exec(open(…))` line agent-repl types to run it when IPython or Python's own REPL wraps that line across rows, as they do in a pane narrower than the line. IPython 8 starts each further row with `...:`, IPython 9 with `⋮`, and Python 3.13 and later end each full row with `\`. agent-repl removed the line only when it fitted on one row.
- When other clients' new entries didn't fit in a `repl_send` or `repl_input` result, the agent's own send wasn't counted as told either, so a later result could report the agent's own cell back to it. It now counts once its result is returned (pi-repl 0.12.1).

## [0.6.0] — 2026-11-03

### Added
- Generated from pi-repl 0.12.0. `repl_send` and `repl_input` results tell the agent of other clients' new entries in the records of the sessions it has used, such as your `agent-repl send` cells, Pi Studio's notes and other agents' sends, and of changes to entries it was told of, within 10 entries and 8,000 characters. An entry counts as told when its result is returned uncancelled; each MCP server has its own view, starting empty. `PI_REPL_RECORD_ACTIVITY=off` stops it, and when unset it follows `PI_REPL_PANE_ACTIVITY`. A person's `agent-repl send` prints no report. See [What others send](README.md#what-others-send).
- `repl_history`, a read-only tool: a session's record entries a page at a time, or one in full by its ID.

### Changed
- The Pi helpers in `src/pi-compat` are copied from Pi 1.5. Command output is decoded across chunks, so a multi-byte character split between two reads is no longer garbled, and a command's output is capped at 256 MiB.

## [0.5.0] — 2026-10-30

### Added
- A shortcut for `agent-repl send` for each runtime, named by its file extension: `agent-repl-py`, `-jl`, `-r`, `-hs`, `-clj`, `-rb`, `-java`, `-cpp`, `-f90`, and `agent-repl-octave`, `-matlab` and `-gnuplot` (Octave and MATLAB share `.m`). The first argument is the code, as in `agent-repl-jl 'println(1)'`, with `send`'s options after it. A first argument that starts with `-` makes them all `send`'s, as in `agent-repl-py -f script.py`, and with none the code comes from stdin.

### Changed
- When `-c`'s code is followed by another word, as in `agent-repl-py print 1`, the refusal says to quote the code so it's one argument.

## [0.4.8] — 2026-10-30

### Changed
- `-c`'s code can start on the line after its opening quote, as in `agent-repl send python -c '` with the code on the lines below and the closing `'` on a line of its own. The blank lines before the code are left out of what's sent and recorded. Code from stdin and `-f` is sent as it is.

## [0.4.7] — 2026-10-30

### Added
- `agent-repl send` takes the code as `-c <code>`, one argument, or from a file with `-f <file>` (relative to `--cwd` when given; `-f -` is stdin), as well as piped in. That's shorter from an agent's shell mode, such as Claude Code's `!`, than a heredoc: `agent-repl send python -c 'print(df.head())'`. Their values are taken whole, even when they start with `-`, and `--cwd` isn't looked for inside them. With `-c` or `-f`, stdin isn't read. Code from either is refused as piped code is when it's empty or longer than 200,000 characters, and so are a missing value, a file that can't be read, and code given twice. `-c` leaves the code in your shell history and process listings: use `-f` or stdin for anything sensitive.

## [0.4.6] — 2026-10-30

### Changed
- Generated from pi-repl 0.11.7. Each session records which directory holds its clean record, so an `agent-repl send` from a terminal whose record directory is a different one, such as one with another `TMPDIR`, is refused before anything is sent, rather than kept in a second record. `agent-repl status` and `export` only read, and status says when a session's record directory isn't verified yet or is a different one.
- `repl_send`'s guidance asks agents to save a plot you want to see to an image file and print its path, unless you want a window.

## [0.4.5] — 2026-10-30

### Added
- Generated from pi-repl 0.11.6: LFortran's session has a clean record. The cells sent through agent-repl, the agent's and `agent-repl send lfortran`'s, are recorded, `agent-repl status lfortran` shows where, and `agent-repl export lfortran` writes the record as Markdown. Cells you run at LFortran's prompt aren't recorded.

### Changed
- `agent-repl send lfortran` records under your name, with a `cli:send:` request ID, as `send` does for the other runtimes. Like `send`, it refuses empty code, invalid UTF-8 and code over 200,000 characters, and it refuses `--notice` and `--lease-wait`, which are for the pane runtimes.

## [0.4.4] — 2026-10-30

### Added
- `agent-repl name [name|--clear]` shows, sets or clears the name your own sends are recorded under. The name is saved for your account and shared with Pi's `/repl name`; `PI_REPL_USER_NAME` overrides it, and `User` is used when neither is set. `agent-repl send` and `env` record under it, with `cli:send:` and `cli:env:` request IDs, and say so if the saved name can't be used. `agent-repl send lfortran` is still recorded as `/repl send` for now.

### Changed
- Generated from pi-repl 0.11.5, by way of 0.11.4: late `/repl send` and `/repl env` results in Pi's conversation, and people's names in the record. agent-repl has no conversation, so the late results change nothing here.

## [0.4.3] — 2026-10-30

### Changed
- Generated from pi-repl 0.11.3.
- When an agent's code outlasts `repl_send`'s wait, its output is recorded when it finishes, and the session stays held until then; the result tells the agent not to send it again. The MCP server waits for such sends before it exits, saying so on stderr every minute. A client that kills it sooner (the MCP SDK allows about four seconds) leaves the send without an owner, and its lease goes stale 30 seconds later.
- `agent-repl status` says which send holds a session.

## [0.4.2] — 2026-10-30

### Changed
- Generated from pi-repl 0.11.2.
- `agent-repl send` takes every runtime again, and waits until the code is done, however long it runs, so its output is recorded as its own and no other send can take it. That fixes 0.4.0's problem, which 0.4.1 avoided by taking only `lfortran`. After 20 seconds (`--notice <seconds>`) it says the code is still running. If another send has the session, it waits up to 60 seconds (`--lease-wait <seconds>`) for it, and gives up without sending. Ctrl-C before the code is sent cancels it; after that, the first press keeps waiting and a second stops waiting, with a warning. It sends nothing it can't record, and refuses empty code, invalid UTF-8, and code over 200,000 characters. `agent-repl env` waits the same way.

## [0.4.1] — 2026-10-29

### Fixed
- `agent-repl send` takes only `lfortran` for now. A send to another runtime waits 20 s, and a cell that ran longer outlasted the command: the session's send lease then lapsed, and the session's next send recorded that cell's late output as its own. LFortran's sends go through its helper, which matches output to cells, so they're unaffected. The other runtimes come back once pi-repl can wait for a cell to settle. Found in review.

## [0.4.0] — 2026-10-29

### Changed
- Generated from pi-repl 0.11.1.

### Added
- Experimental LFortran sessions, from pi-repl 0.11, which need LFortran's `main` branch. `agent-repl lfortran`, or `repl_start` with `runtime: "lfortran"`, starts `pi-repl-lfortran`: you work at LFortran's own prompt, and the agent's cells go to the same kernel through pi-repl's helper. `repl_send`, `repl_status`, and `agent-repl status`, `attach` and `stop` take `lfortran`.
- The `repl_input` tool answers a READ that one of the agent's LFortran cells waits on, and `agent-repl input <text>` answers it from a terminal.
- `agent-repl send [runtime]` runs code from stdin in a running session, as `repl_send` does, and prints the result.

## [0.3.5] — 2026-10-21

### Changed
- Generated from pi-repl 0.10.5.

### Fixed
- GHCi, Octave and MATLAB: the footer's Node helper is stopped after 5 s by a small Node supervisor instead of perl's `alarm`, so a Node startup hook that catches SIGALRM can no longer hold up the send. Perl is no longer needed.

## [0.3.4] — 2026-10-21

### Changed
- Generated from pi-repl 0.10.4.

### Fixed
- Echo Off: output that doesn't end its line is no longer lost, or followed by the loader line in the next result.
- GHCi: the footer's Node helper runs with a five-second alarm timeout, and Ctrl-C while it waits no longer leaves the send unfinished.
- Java: a footer that throws no longer leaves the send unfinished.

## [0.3.3] — 2026-10-20

### Changed
- Generated from pi-repl 0.10.3.

### Fixed
- gnuplot: stopping a session no longer fails on a Mac that runs processes as `nobody` (UID −2).

## [0.3.2] — 2026-10-20

### Changed
- Generated from pi-repl 0.10.2. Its stop helper can be told which of a host's own sessions are gnuplot sessions; agent-repl's behaviour is unchanged.

## [0.3.1] — 2026-10-20

### Changed
- Generated from pi-repl 0.10.1.

### Fixed
- Ruby: Ctrl-C while a send's footer waits no longer leaves the send unfinished.
- Octave: stopping a session no longer leaves an `octave-workspace` file in its working directory.
- Octave and MATLAB: the footer's Node helper runs with a five-second alarm timeout, and in Octave Ctrl-C while it waits no longer leaves the send unfinished.

## [0.3.0] — 2026-10-20

### Changed
- Generated from pi-repl 0.10.0. Its new run-start pane text needs Pi's run events, which agent-repl doesn't have, so `PI_REPL_PANE_ACTIVITY=on` and `send` both report pane text only in send results here, as the README now says. The attach notice now names the model provider.

### Fixed
- A tmux command killed at its timeout counts as failed even when it reports exit code 0, so a timed-out pane capture is no longer taken as an empty pane. From pi-repl 0.10.0.

## [0.2.0] — 2026-10-20

### Added
- `repl_send` starts its result with the pane text the agent hasn't seen since its own last send, such as what you typed at the prompt, and `repl_status` previews it. Set `PI_REPL_PANE_ACTIVITY=off` in the server's environment to turn this off. From pi-repl 0.9.0.

### Changed
- Generated from pi-repl 0.9.0.

## [0.1.6] — 2026-10-19

### Fixed
- `agent-repl attach`, and starting a runtime in a terminal, pass `-u` to tmux. In a terminal without a UTF-8 locale (`LANG` unset, as in Muxy), non-ASCII output such as λ or é showed as underscores.

## [0.1.5] — 2026-10-19

### Changed
- Generated from pi-repl 0.8.6.

### Fixed
- The 0.1.3 done-marker footer no longer waits without limit for its Node helper. In Julia and R, a Node startup hook (`NODE_OPTIONS`) that kept Node running held the cell's completion indefinitely. In Clojure, an interrupt while the footer waited left the tmux query running.

## [0.1.4] — 2026-10-19

### Changed
- Generated from pi-repl 0.8.5.

### Fixed
- Julia no longer leaves copies of a wrapped submission line in the output, as it did in panes narrower than the `include(...)` line, such as a detached session's default 80 columns.

## [0.1.3] — 2026-10-19

### Changed
- Generated from pi-repl 0.8.4.

### Fixed
- In the Summary and Full displays, output that doesn't end its line no longer runs into the done marker in Python, IPython, Julia, R and Clojure. The marker then stayed in the clean output, as in `c── done · id: … ──`.

## [0.1.2] — 2026-10-19

### Changed
- Generated from pi-repl 0.8.3.

### Fixed
- agent-repl works when the locale is not UTF-8, for example with `LANG` unset. Commands and tools failed with "no panes found", because tmux printed the tabs in its pane listings as `_`.

## [0.1.1] — 2026-10-19

### Changed
- Generated from pi-repl 0.8.2.

### Fixed
- `agent-repl stop` no longer refuses to run on macOS when a process of `nobody` (uid -2) is running.
- IPython shows an expression's value once, as `Out[N]: …`. It used to be printed again as a bare `repr`.

### Documentation
- Set `PI_REPL_AGENT_LABEL` in the OpenCode configuration example: OpenCode 2 identifies itself to MCP servers only as `cli`.

## [0.1.0] — 2026-09-25

First public release.

### Added
- `agent-repl mcp`: an MCP server with pi-repl's `repl_start`, `repl_status` and `repl_send` tools, for Claude Code, Codex, OpenCode and other agents. pi-repl's guidance for agents is kept within Claude Code's 2,048-character limit on tool descriptions by attaching runtime notes to the `target` parameter.
- `agent-repl <runtime>`, `status`, `attach`, `env`, `export` and `stop`: pi-repl's `/repl` commands in a terminal. Starting a runtime attaches to it when run in a terminal.
- Clean-record entries name the agent that sent them, from the MCP client's name, or `PI_REPL_AGENT_LABEL` when set.
- Generated from pi-repl 0.8.1, with pi-repl's own test suite run against the generated copy.
