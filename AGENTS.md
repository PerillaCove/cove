# The Cove

Read the [README](README.md) and the writings it links before changing the model
or its presentation. Read [Elegant Software](https://perillacove.com/writing/elegant-software/)
and its section on timeless testing from the current publication.

Keep the scene runnable on its own. The simulation owns exchange and renewal.
A camera, a selected species, and a different rendering budget must all leave
the underlying result intact. Keep host navigation and account data outside
this repository. Check the [rights and credits](NOTICE.md) before adding assets.

Use pnpm. Read files in full before editing. For behavior changes, start with
a failing test of the consequence, then run `pnpm test` and `pnpm build`.
Review movement, framing and readability in the browser.

Start from current main and work on a topic branch. Use pull requests and
wait for green CI before merging. Never commit or push directly to main.
Keep the first paragraph of the README in plain text. It also opens the
in-scene panel.

When Cove is a submodule in the PerillaCove workspace, read the parent
workspace’s `AGENTS.md` before merging. Follow its on-demand sync instructions
to carry the merged Cove commit into the web app. Skip this step in
standalone checkouts.
