export function matchesTableRow(value, query) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const text = value.toLocaleLowerCase();
  return terms.every(term => text.includes(term));
}

// The input order is the source order, including when changing columns/direction.
export function sortTableRows(rows, column, descending = false, locale) {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  const entries = rows.map((row, index) => ({ row, index, value: (row.cells[column]?.textContent ?? '').trim() }));
  const numeric = entries.every(({ value }) => !value || (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) && Number.isFinite(Number(value))));
  return entries.sort((a, b) => {
    if (!a.value || !b.value) return Number(!a.value) - Number(!b.value) || a.index - b.index;
    const compared = numeric ? Number(a.value) - Number(b.value) : collator.compare(a.value, b.value);
    return (descending ? -compared : compared) || a.index - b.index;
  }).map(({ row }) => row);
}

for (const block of globalThis.document?.querySelectorAll('.doc-table[data-table-sort]') ?? []) {
  const table = block.querySelector('table');
  const body = table?.tBodies[0];
  const headers = [...(table?.tHead?.rows[0]?.cells ?? [])];
  if (!body || !headers.length) continue;
  const rows = [...body.rows];
  const buttons = headers.map(header => {
    const label = header.textContent.trim();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'doc-table-sort';
    button.setAttribute('aria-label', `Sort by ${label}, ascending`);
    const indicator = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    indicator.setAttribute('viewBox', '0 0 16 16');
    indicator.setAttribute('focusable', 'false');
    indicator.setAttribute('aria-hidden', 'true');
    for (const [direction, points] of [['up', '4 6 8 2 12 6'], ['down', '4 10 8 14 12 10']]) {
      const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      chevron.setAttribute('points', points);
      chevron.setAttribute('class', `doc-table-sort-${direction}`);
      indicator.append(chevron);
    }
    button.append(indicator);
    header.append(button);
    return { button, label };
  });
  headers.forEach((header, column) => {
    buttons[column].button.addEventListener('click', () => {
      const descending = header.getAttribute('aria-sort') === 'ascending';
      for (const [index, other] of headers.entries()) {
        other.removeAttribute('aria-sort');
        buttons[index].button.setAttribute('aria-label', `Sort by ${buttons[index].label}, ascending`);
      }
      header.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      buttons[column].button.setAttribute('aria-label', `Sort by ${buttons[column].label}, ${descending ? 'ascending' : 'descending'}`);
      for (const row of sortTableRows(rows, column, descending, document.documentElement.lang || undefined)) body.append(row);
    });
  });
}

for (const [index, tableBlock] of [...(globalThis.document?.querySelectorAll('.doc-table[data-table-filter]') ?? [])].entries()) {
  const controls = tableBlock.querySelector('.doc-table-filter');
  const input = controls?.querySelector('input[type="search"]');
  const status = controls?.querySelector('.doc-table-count');
  const body = tableBlock.querySelector('table tbody');
  if (!controls || !input || !status || !body) continue;
  const rows = [...body.rows];
  body.id ||= `doc-table-body-${index + 1}`;
  input.setAttribute('aria-controls', body.id);
  controls.hidden = false;
  const update = () => {
    let visible = 0;
    for (const row of rows) {
      row.hidden = !matchesTableRow(row.textContent, input.value);
      if (!row.hidden) visible++;
    }
    status.textContent = `Showing ${visible} of ${rows.length} rows`;
  };
  input.addEventListener('input', update);
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && input.value) {
      input.value = '';
      update();
    }
  });
  update();
}

for (const [index, block] of [...(globalThis.document?.querySelectorAll('.doc-definition-list-wrap[data-definition-filter]') ?? [])].entries()) {
  const controls = block.querySelector('.doc-definition-filter');
  const input = controls?.querySelector('input[type="search"]');
  const status = controls?.querySelector('.doc-definition-count');
  const list = block.querySelector('dl.doc-definition-list');
  if (!controls || !input || !status || !list) continue;
  const pairs = [...list.children].filter(child => child.tagName === 'DT' && child.nextElementSibling?.tagName === 'DD')
    .map(term => [term, term.nextElementSibling]);
  list.id ||= `doc-definition-list-${index + 1}`;
  input.setAttribute('aria-controls', list.id);
  controls.hidden = false;
  const update = () => {
    let visible = 0;
    for (const [term, definition] of pairs) {
      const matches = matchesTableRow(`${term.textContent} ${definition.textContent}`, input.value);
      term.hidden = definition.hidden = !matches;
      if (matches) visible++;
    }
    status.textContent = `Showing ${visible} of ${pairs.length} terms`;
  };
  input.addEventListener('input', update);
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && input.value) {
      input.value = '';
      update();
    }
  });
  update();
}
