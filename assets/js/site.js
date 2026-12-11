(() => {
  const input = document.querySelector('#note-search');
  if (!input) return;

  const cards = [...document.querySelectorAll('.note-card')];
  const groups = [...document.querySelectorAll('.topic-group')];
  const status = document.querySelector('#search-status');
  let index = null;

  function filter() {
    const words = input.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    let visible = 0;
    cards.forEach(card => {
      const text = index?.get(card.dataset.noteUrl) || card.textContent.toLocaleLowerCase();
      card.hidden = !words.every(word => text.includes(word));
      if (!card.hidden) visible += 1;
    });
    groups.forEach(group => {
      group.hidden = ![...group.querySelectorAll('.note-card')].some(card => !card.hidden);
    });
    document.querySelector('#no-results').hidden = visible > 0;
    status.textContent = words.length ? `${visible} ${visible === 1 ? 'note' : 'notes'} found${index ? '' : ' · searching titles and previews'}` : '';
  }

  input.addEventListener('input', filter);
  fetch(input.dataset.index)
    .then(response => {
      if (!response.ok) throw new Error('Search index unavailable');
      return response.json();
    })
    .then(notes => {
      index = new Map(notes.map(note => [note.url, `${note.title} ${note.topic} ${note.content}`.toLocaleLowerCase()]));
      filter();
    })
    .catch(() => { /* Title and preview search remains available offline. */ });
})();

/* Progressive enhancements. Each block is independent and guarded, so a
   failure in one never disables search or the others, and the page is
   fully usable with JavaScript disabled or partially unsupported. */
(() => {
  const bar = document.querySelector('#reading-progress');
  if (!bar) return;
  let frame = null;
  const update = () => {
    frame = null;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar.style.transform = `scaleX(${ratio})`;
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  update();
})();

(() => {
  document.querySelectorAll('.prose h2[id], .prose h3[id], .prose h4[id]').forEach(heading => {
    const link = document.createElement('a');
    link.className = 'heading-anchor';
    link.href = `#${heading.id}`;
    link.textContent = '#';
    link.setAttribute('aria-label', `Link to “${heading.textContent.trim()}”`);
    heading.append(link);
  });
})();

(() => {
  if (!navigator.clipboard?.writeText) return;
  document.querySelectorAll('.prose pre').forEach(pre => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-copy';
    button.textContent = 'Copy';
    button.addEventListener('click', async () => {
      try {
        const clone = pre.cloneNode(true);
        clone.querySelector('.code-copy')?.remove();
        await navigator.clipboard.writeText(clone.innerText.replace(/\n$/, ''));
        button.textContent = 'Copied';
        button.classList.add('copied');
        setTimeout(() => {
          button.textContent = 'Copy';
          button.classList.remove('copied');
        }, 1600);
      } catch { /* Clipboard permission denied: leave the text selectable. */ }
    });
    pre.append(button);
  });
})();
