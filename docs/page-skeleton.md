# Page skeleton

Use this shape for a repository page. Do not invent a second docs root. This file lives next to the other docs.

## What it is

One paragraph. Name the program and who it is for. No tour.

## How to run the checks

Name the commands that already exist in the repo. Do not add a check that the repo does not run.

## Where issues go

If the repo has a `forgejo` remote, file the issue there. If a GitHub issue already exists, copy it onto that forge and link the GitHub item. Do not open a GitHub branch for it.

If the repo has no `forgejo` remote and `origin` is GitHub, file the issue on GitHub.

## The mirror

A cleaned public repository is a push mirror. The GitHub site is the public window, not the workshop. Work and merge happen on the forge remote when that remote exists. An ungutted private repository still uses a clean-history snapshot the first time it is opened to the public.

## Release notes

Same headings on every tag:

- What changed
- What to check
- What was left out

Cutting the tag is a separate decision. This skeleton does not cut one.
