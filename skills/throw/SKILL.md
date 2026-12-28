---
name: throw
description: Throw the slipper right now, to check that it works or to film it. Blocks nothing.
argument-hint: "[slipper | baguette | fish | random]"
disable-model-invocation: true
allowed-tools: Bash(node *)
---

This already ran: !`node "${CLAUDE_PLUGIN_ROOT}/src/cli.js" throw $ARGUMENTS`

Repeat that output to the user in one short line and stop. If it says nothing was thrown, add the reason in plain words.
