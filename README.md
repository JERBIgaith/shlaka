<h1 align="center">Shlaka</h1>
<p align="center"><b>A flying slipper that stops your AI agent from doing something stupid.</b></p>
<p align="center"><img src="docs/demo.gif" alt="Claude Code is about to delete the home folder. A slipper flies across the screen, hits it, and the command is blocked." width="800"></p>

Your agent tries `rm -rf ~`. A slipper flies in from off-screen, **SHLAK!**, and the command never runs.

*Shlaka* (شلاكة) is Tunisian for the slipper you did not see coming.

## Install

In [Claude Code](https://code.claude.com):

```
/plugin marketplace add JERBIgaith/shlaka
/plugin install shlaka@shlaka
```

Then throw one to check that it works:

```
/shlaka:throw
```

Or press the **🩴 Shlaka!** button above the prompt.

You need Node 18 or newer. There is nothing else to install: no Electron, no npm packages, no network calls.

## What gets the slipper

| | Examples |
| :- | :- |
| **Blocked** | Deleting your home folder, the whole project, `.git` or a system folder. Force-pushing to `main`. Dropping a database. Formatting a disk. `terraform destroy -auto-approve`. Fork bombs. |
| **Asks you first** | Deleting any other folder. `git reset --hard`, `git clean -f`. `DROP TABLE`, or `DELETE` with no `WHERE`. `curl ... \| bash`. Deleting Docker volumes. |
| **Left alone** | `rm -rf node_modules`, and anything else that gets rebuilt. Temp folders. A commit message that only *mentions* `rm -rf /`. |

If you run with permission prompts switched off, "asks you first" becomes "blocked", because there's nobody to ask.

Try any command without running it:

```
node src/cli.js check "git push --force origin main"
```

## Throw something else

There's also a `baguette` and a wet `fish`. Put this in `~/.shlaka.json`:

```json
{
  "throwable": "random",
  "sound": true,
  "animation": true,
  "allow": ["git reset --hard"]
}
```

`allow` lists exact commands that never get the slipper. If your agent tries to edit this file, it gets the slipper.

**Want to throw your own thing?** It takes one picture and five lines of JSON. See [CONTRIBUTING.md](CONTRIBUTING.md).

## How it works

A Claude Code [hook](https://code.claude.com/docs/en/hooks) reads each shell command before it runs. A small parser splits it into the commands that would really execute, including the ones inside `bash -c`, `$(...)`, `ssh` and pipes, and the rules look at those.

The block is decided first and the slipper is thrown second, so if the animation fails, you're still protected. The animation uses what each system already has:

| System | Drawn with | Status |
| :- | :- | :- |
| Linux | Python and GTK 3 | Tested. Needs a desktop that can draw see-through windows, which most can. |
| Windows | PowerShell and WPF | New. Please [report](../../issues) anything odd. |
| macOS | `osascript` and Core Animation | New. Please [report](../../issues) anything odd. |

Over SSH there's no screen to throw at, so you get the block without the slipper.

## It's a slipper, not a sandbox

Shlaka catches the classic mistakes. It can't see inside a script your agent writes and then runs, and a determined agent can find a way around it. Keep backups, and use a real sandbox for anything that matters.

The demo above is a real Claude Code session with a scripted model and a fake home folder. No thesis was harmed.

## License

MIT
