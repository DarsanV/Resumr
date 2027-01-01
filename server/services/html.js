const { parseDocument } = require("htmlparser2");
const { selectAll, selectOne } = require("css-select");
const { removeElement, textContent } = require("domutils");
const ServiceError = require("./ServiceError");

// Only application-defined selectors are used. Bound the DOM before selecting,
// including HTML embedded inside a JSON-LD job description.
function parseHtml(html) {
  const invalid = () => new ServiceError(422, "Public document is too complex.");
  if (html.split("<", 32001).length > 32000) throw invalid();
  const root = parseDocument(html);
  let elements = 0;
  function check(node, depth) {
    if (depth > 100 || (node.name && ++elements > 15000)) throw invalid();
    for (const child of node.children ?? []) check(child, depth + 1);
  }
  check(root, 0);
  const all = selector => selectAll(selector, root);
  const first = selector => selectOne(selector, root);
  function clean() {
    for (const node of all("script,style,form,noscript,nav,footer,svg,iframe,template,[hidden],[aria-hidden=true]")) {
      removeElement(node);
    }
  }
  return { root, all, first, clean, text: selector => textContent(first(selector) || []) };
}

module.exports = { parseHtml, textContent };
