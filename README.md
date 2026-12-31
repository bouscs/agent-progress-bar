# agent-progress-bar

A Claude Code mod that shows a progress bar for every running agent, right above the prompt.

```
Review the login     ██████████████░░░░░░  71%  5/7  checking the tests     last action just now
Find old API calls   ██████░░░░░░░░░░░░░░  29%  2/7  reading src/server     last action 40 s ago
Compare libraries    ████████████████████ 100%  4/4  finished
```

The band appears when an agent starts and leaves when the last one ends. It works in any project, with nothing to set up.

## Install

In a terminal session of Claude Code:

```
/plugin install agent-progress-bar --marketplace bouscs/agent-progress-bar
```

Answer `y` to add the marketplace, then choose a scope. The user scope turns it on in all your projects.

From a shell:

```
claude plugin install agent-progress-bar --marketplace bouscs/agent-progress-bar
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `bouscs/agent-progress-bar`, then Add plugin.

Sessions that were already open pick it up with `/reload-plugins`.

## Language

The words on the band are in English. For Portuguese, set the `language` option to `pt`, either on the screen shown while installing or later in the config menu.

## How the percentage is worked out

It is the number of finished steps divided by the number of steps.

1. When an agent starts, the mod adds a short request to the end of its task: list your steps, and report each time you finish one.
2. The agent reports with a small tool the mod provides, `report_progress`.
3. The band shows the last report.

So the number does not measure time: a step of one minute counts as much as one of twenty. It also depends on the agent reporting. One that reports nothing shows "no steps reported yet" and no percentage.

The time since the last action does not depend on the agent. The mod measures it from the tools the agent uses. After five minutes without one, the row changes colour and asks "no action for 5 min?".

## What it changes in your sessions

- Every agent's task gets that request added at the end, a few lines of text.
- Agents use a few more tokens: that request, and one short tool call per report. They usually send a report along with their next step, so it seldom takes a turn of its own.
- `report_progress` is in the tool list. It only updates the band, so it never asks for permission.
- It reads and writes no files, and sends nothing anywhere.
- In sessions without a prompt, such as `claude -p`, it does nothing.

At most six rows are shown. Any others are counted on the last line.

## Development

```
claude --plugin-dir .
claude plugin test .
claude plugin validate .
```

## License

MIT
