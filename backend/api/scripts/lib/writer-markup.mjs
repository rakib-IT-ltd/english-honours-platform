// The small text format of the writer draft files: blank-line separated paragraphs, "### " for a
// small heading and "- " for list items. Converts it to the HTML the editor stores (everything is
// escaped, so nothing from a file can inject markup) and to the plain text kept beside it.

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function markupToHtml(source) {
  const html = [];
  let items = [];
  const flush = () => {
    if (items.length > 0) {
      html.push(`<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`);
      items = [];
    }
  };
  for (const block of source
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)) {
    if (block.startsWith('- ')) {
      items.push(block.slice(2).trim());
      continue;
    }
    flush();
    if (block.startsWith('### ')) html.push(`<h3>${escapeHtml(block.slice(4).trim())}</h3>`);
    else html.push(`<p>${escapeHtml(block)}</p>`);
  }
  flush();
  return html.join('');
}

export function markupToText(source) {
  return source
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((block) => (block.startsWith('### ') ? block.slice(4) : block.replace(/^- /, '')))
    .join('\n\n');
}
