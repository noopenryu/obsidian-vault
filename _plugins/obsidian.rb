require "cgi"
require "pathname"

module ObsidianVault
  # Generate pages without adding front matter to the original Obsidian notes.
  class Generator < Jekyll::Generator
    safe true
    priority :low

    def generate(site)
      markdown = site.static_files.select { |file| file.extname.downcase == ".md" }
      notes = markdown.map do |file|
        path = file.relative_path.delete_prefix("/")
        page = Jekyll::PageWithoutAFile.new(site, site.source, File.dirname(path), File.basename(path))
        page.content = File.read(file.path, encoding: "utf-8")
        page.data.merge!(
          "layout" => "note",
          "title" => File.basename(path, ".md"),
          "source_path" => path,
          "topic" => topic(path),
          "empty" => page.content.strip.empty?,
          "render_with_liquid" => false,
          "permalink" => "/notes/#{path.delete_suffix('.md').split('/').map { |part| Jekyll::Utils.slugify(part, mode: 'default') }.join('/')}/"
        )
        page
      end

      # Also accept notes that already have Jekyll front matter.
      site.pages.select { |page| File.extname(page.path).downcase == ".md" }.each do |page|
        page.data["layout"] = "note"
        page.data["title"] ||= File.basename(page.path, ".md")
        page.data["source_path"] = page.path
        page.data["topic"] = topic(page.path)
        page.data["empty"] = page.content.strip.empty?
        page.data["render_with_liquid"] = false
        notes << page
      end

      collisions = notes.group_by(&:url).select { |_, pages| pages.size > 1 }
      raise "Notes have conflicting URLs: #{collisions.keys.join(', ')}" unless collisions.empty?

      notes.each do |page|
        page.content = convert_wikilinks(page.content, page, notes, site)
      end
      site.static_files -= markdown
      site.pages.concat(notes.reject { |page| site.pages.include?(page) })
      site.config["notes"] = notes.sort_by { |page| [page.data["topic"].downcase, page.data["title"].downcase] }
      site.config["topics"] = notes.group_by { |page| page.data["topic"] }.sort.to_h
    end

    def topic(path)
      parts = File.dirname(path).split("/")
      parts.shift if parts.first == "Computer Science"
      parts == ["."] || parts.empty? ? "Inbox" : parts.join(" / ")
    end

    def convert_wikilinks(content, current, notes, site)
      # Leave fenced and inline code examples intact.
      content.split(/(^```[^\n]*\n.*?^```[^\n]*$|^~~~[^\n]*\n.*?^~~~[^\n]*$|`[^`\n]+`)/m).map do |part|
        next part if part.start_with?("```", "~~~", "`")

        part.gsub(/(!?)\[\[([^\]]+)\]\]/) do
          embedded = Regexp.last_match(1) == "!"
          target, label = Regexp.last_match(2).split("|", 2)
          target, heading = target.split("#", 2)
          if embedded && target.match?(/\.(png|jpe?g|gif|svg|webp|avif)$/i)
            asset = site.static_files.find { |file| file.relative_path.delete_prefix("/") == target } ||
                    site.static_files.find { |file| File.basename(file.path) == target }
            raise "Missing image #{target} in #{current.path}" unless asset

            url = site.config.fetch("baseurl", "") + asset.relative_path
            %(<img src="#{CGI.escapeHTML(escape_path(url))}" alt="#{CGI.escapeHTML(label || File.basename(target, '.*'))}" loading="lazy">)
          else
            matches = notes.select do |page|
              path = page.data["source_path"].delete_suffix(".md")
              path == target.delete_suffix(".md") || File.basename(path) == target.delete_suffix(".md")
            end
            destination = target.empty? ? current : matches.first
            raise "Unresolved or ambiguous note #{target} in #{current.path}" if !destination || matches.size > 1

            url = site.config.fetch("baseurl", "") + destination.url
            url += "##{Jekyll::Utils.slugify(heading)}" if heading
            %(<a href="#{CGI.escapeHTML(escape_path(url))}">#{CGI.escapeHTML(label || (heading ? "#{target} › #{heading}" : target))}</a>)
          end
        end
      end.join
    end

    def escape_path(path)
      path.split("/", -1).map { |part| CGI.escape(part).gsub("+", "%20").gsub("%23", "#") }.join("/")
    end
  end
end
