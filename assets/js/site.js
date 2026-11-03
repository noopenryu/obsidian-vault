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
