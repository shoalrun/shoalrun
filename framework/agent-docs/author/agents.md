---
id: guide.write-with-agents
title: Write with agents
summary: Use your existing coding agent with project guidance, templates, and
  provider-free documentation tools.
type: overview
area: authoring
subarea: authoring-agent-workflows
audiences:
  - authors
canonical: /author/agents
---

# Write with agents

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Docs](https://www.shoalrun.com/.well-known/shoalrun/navigation/docs-50f26fe22670.txt) (ID: docs). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Docs](https://www.shoalrun.com/what-is-shoalrun.md) > Write documentation > Write with agents > Overview

**Updated: 2026-11-22.**

Start here to choose an agent-authoring workflow. Your coding agent writes and edits files with its own model and permissions. Shoalrun supplies project guidance, templates, and checks without an additional authoring provider key.

## Choose a writing task

For most edits, use the ordinary working-tree workflow. The guides separate setup, procedures, explanations, and command lookup:

| Task                                              | Start here                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Draft a new page                                  | [Use your coding agent](https://www.shoalrun.com/author/coding-agent.md)                   |
| Check edits in your working tree                  | [Check working-tree documentation edits](https://www.shoalrun.com/author/workspace.md)     |
| Give your agent the bundled workflow instructions | [Use agent skills](https://www.shoalrun.com/contribute/agent-skills.md)                    |
| Understand what the tools do                      | [Authoring tools for your coding agent](https://www.shoalrun.com/author/agent-overview.md) |
| Understand validation coverage and freshness      | [How snapshot validation works](https://www.shoalrun.com/author/agent-workflow.md)         |
| Look up commands, fields, and limits              | [Authoring command reference](https://www.shoalrun.com/author/workspace/commands.md)       |
| Maintain an existing checked-plan client          | [Apply a checked edit plan](https://www.shoalrun.com/author/authoring-agent.md)            |

The discovery and snapshot-validation tools are experimental. You can also edit source files and run a normal build with your existing tools. Checked edit plans are an optional workflow for clients that already use them.

## Review the result

Review the diff, supporting sources, and built HTML and Markdown before accepting an edit. Use the validation explanation above to interpret coverage, skipped checks, and result freshness. You decide when the result is ready to publish.

## Shared writing guidance

[Design templates](https://www.shoalrun.com/author/design-templates.md) and [Design a writing guide](https://www.shoalrun.com/author/design-writing-guides.md) explain how to give your agent useful project conventions. The [example writing guide](https://www.shoalrun.com/author/writing-style.md) is a starting point to adapt.

## Related reading

### Reference while working

- [Authoring tools for your coding agent](https://www.shoalrun.com/author/agent-overview.md) — Understand which work belongs to your agent and which checks Shoalrun supplies. (Status: experimental.)

### Related topics

- [Authoring tools for your coding agent](https://www.shoalrun.com/author/agent-overview.md) — Choose a procedure or command reference for your authoring task. (Status: experimental.)

- [Apply a checked edit plan](https://www.shoalrun.com/author/authoring-agent.md) — Start with the agent authoring workflow. (Status: experimental.)

- [Use your coding agent](https://www.shoalrun.com/author/coding-agent.md) — Choose the authoring workflow that fits how you work.
