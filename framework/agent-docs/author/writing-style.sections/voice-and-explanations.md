---
id: reference.writing-style
title: "Writing guide: Shoalrun house style"
summary: Follow Shoalrun's house style or adapt its rules and examples for your
  own project.
type: reference
area: authoring
subarea: authoring-writing
canonical: /author/writing-style
---

# Writing guide: Shoalrun house style

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Reference](https://www.shoalrun.com/.well-known/shoalrun/navigation/reference-tab-50f26fe22670.txt) (ID: reference-tab). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Reference](https://www.shoalrun.com/cli.md) > Authoring reference > Writing guide

**Updated: 2026-11-22.**

Parent page: [Full Markdown page](/author/writing-style.md)

This page is an example of a project writing guide. The rules below are the house style for Shoalrun's own documentation site, and authors and agents use them through project instructions. Shoalrun doesn't automatically apply these rules to other projects.

## Voice and explanations

Use natural contractions such as “don't,” “can't,” “it's,” and “you're.” Keep expanded forms when emphasis or clarity needs them. Preserve exact commands, configuration values, API fields, error messages, and quotations. Vale's `Shoalrun.Contractions` rule flags common expanded forms for review; contractions themselves are accepted.

Address the reader as “you.” Use active voice and concrete verbs. Start a paragraph with its main point, then supply the reason or example needed to understand it. Keep sentences short enough to follow without breaking every thought into a separate paragraph.

Name the action and its result. Replace claims such as “powerful,” “seamless,” and “easy” with behavior the reader can observe. Avoid inflated words, ceremonial introductions, repeated summaries, and invented terminology.

| Before                                                            | Better                                                                                                                    | Reason                                       |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `Utilize the configuration to leverage publication capabilities.` | “Set the channel and version in the page's frontmatter.”                                                                  | Names the fields and action.                 |
| `It is important to note that a Markdown twin is generated.`      | “The build creates a Markdown copy of each published page.”                                                               | Identifies the actor and defines the result. |
| “Run CI to validate it.”                                          | “Run the project's automated checks. Continuous integration (CI) runs those checks when code changes.”                    | Explains the acronym and mechanism.          |
| “Hybrid improves relevance.”                                      | “Hybrid search combines word matching and vector rankings. Whether it helps depends on the queries and ranking settings.” | Defines the term and limits the claim.       |

Define an unfamiliar term at its first useful appearance, even when the glossary also defines it. Explain acronyms before using them repeatedly. Prefer one small example to a chain of new terms. Preserve exact command, field, model, and component names in code formatting.
