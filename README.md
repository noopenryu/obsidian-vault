# Engineering Notes

An Obsidian vault published as a searchable Jekyll notebook on GitHub Pages.

**Website:** https://noopenryu.github.io/obsidian-vault/

## Write notes

Keep editing Markdown files in Obsidian as usual. The build automatically publishes
all `.md` notes, including newly created files, without requiring front matter or
moving them to another folder. Folder names become topics, and empty notes are
marked as unwritten. The README and Obsidian workspace settings are excluded.

Obsidian image embeds such as `![[Pasted image 20260712215517.png]]` and wiki links
such as `[[Volatile Keyword in Java]]`, `[[Note|Label]]`, and `[[Note#Heading]]`
are converted during the build. Use full vault paths for notes with duplicate names.
Code examples are preserved. Use standard Markdown for embedding a note's content.
Notes with existing YAML front matter are also supported.

All notes are public when published. Keep private notes outside this repository.

## Preview locally

Install Ruby 3.3 and Bundler, then run:

```sh
bundle install
bundle exec jekyll serve --livereload
```

Open http://localhost:4000/obsidian-vault/. After editing `_config.yml` or a plugin,
restart the server.

To build and verify the site:

```sh
bundle exec jekyll build
python3 scripts/check_site.py
```

## Deploy

In the repository's **Settings → Pages → Build and deployment**, select **GitHub
Actions** as the source. Every push to `main` builds, checks, and deploys the site.
Pull requests build and check the site without publishing it.

The custom build in `.github/workflows/pages.yml` runs `_plugins/obsidian.rb`;
GitHub's built-in branch-based Jekyll builder does not run custom plugins.
To move the site, update `url`, `baseurl`, and `repository` in `_config.yml`, plus
the `BASE` path in `scripts/check_site.py`.
