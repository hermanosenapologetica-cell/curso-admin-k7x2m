/* admin/sanitizer.js — Sanitizador estricto de HTML para evitar XSS.
 * Permite únicamente etiquetas y estilos seguros para el editor WYSIWYG.
 */
(function () {
  'use strict';

  const TAGS_PERMITIDOS = new Set([
    'H1', 'H2', 'H3', 'H4', 'P', 'DIV', 'SPAN', 'BR', 'HR',
    'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'SUB', 'SUP',
    'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'FONT'
  ]);

  const ESTILOS_PERMITIDOS = new Set([
    'color', 'background-color', 'background', 'font-size', 'font-family',
    'font-weight', 'font-style', 'text-decoration', 'text-align',
    'line-height', 'letter-spacing', 'padding', 'padding-top', 'padding-bottom',
    'padding-left', 'padding-right', 'margin', 'margin-top', 'margin-bottom',
    'border', 'border-left', 'border-radius', 'max-width'
  ]);

  function limpiarStyle(raw) {
    if (!raw) return '';
    const out = [];
    const partes = String(raw).split(';');
    for (let i = 0; i < partes.length; i++) {
      const p = partes[i].trim();
      if (!p) continue;
      const idx = p.indexOf(':');
      if (idx <= 0) continue;
      const prop = p.slice(0, idx).trim().toLowerCase();
      const val = p.slice(idx + 1).trim();
      if (!ESTILOS_PERMITIDOS.has(prop)) continue;
      if (/url\s*\(|image-set\s*\(|-webkit-image-set\s*\(|cross-fade\s*\(|element\s*\(|expression\s*\(|javascript:|vbscript:|@import|-moz-binding|behavior\s*:/i.test(val)) continue;
      if (val.length > 160) continue;
      out.push(prop + ':' + val);
    }
    return out.join('; ');
  }

  function urlSegura(href) {
    const u = String(href || '').trim();
    if (!u) return '';
    if (u.startsWith('#')) return /^#[a-zA-Z0-9_-]+$/.test(u) ? u : '';
    if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
    return '';
  }

  function limpiarNodo(node, doc) {
    if (node.nodeType === 3) return doc.createTextNode(node.nodeValue);
    if (node.nodeType !== 1) return null;

    const tag = node.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' ||
        tag === 'EMBED' || tag === 'SVG' || tag === 'MATH' || tag === 'FORM' ||
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'LINK' || tag === 'META') {
      return null;
    }

    if (!TAGS_PERMITIDOS.has(tag)) {
      const frag = doc.createDocumentFragment();
      for (let i = 0; i < node.childNodes.length; i++) {
        const limpio = limpiarNodo(node.childNodes[i], doc);
        if (limpio) frag.appendChild(limpio);
      }
      return frag;
    }

    const outTag = tag === 'FONT' ? 'SPAN' : tag;
    const nuevo = doc.createElement(outTag.toLowerCase());

    if (tag === 'FONT') {
      const est = [];
      const col = node.getAttribute('color');
      const face = node.getAttribute('face');
      const size = node.getAttribute('size');
      if (col && /^[#a-zA-Z0-9(),.\s%-]{1,40}$/.test(col)) est.push('color:' + col);
      if (face && /^[a-zA-Z0-9\s,'"-]{1,80}$/.test(face)) est.push('font-family:' + face);
      if (size) {
        const mapa = { '1': '11px', '2': '13px', '3': '16px', '4': '18px', '5': '22px', '6': '26px', '7': '32px' };
        if (mapa[size]) est.push('font-size:' + mapa[size]);
      }
      const prevStyle = limpiarStyle(node.getAttribute('style'));
      const total = [prevStyle, est.join('; ')].filter(Boolean).join('; ');
      if (total) nuevo.setAttribute('style', total);
    } else {
      const style = limpiarStyle(node.getAttribute('style'));
      if (style) nuevo.setAttribute('style', style);
    }

    const align = node.getAttribute('align');
    if (align && /^(left|center|right|justify)$/i.test(align)) {
      const s = nuevo.getAttribute('style') || '';
      if (!/text-align\s*:/i.test(s)) {
        nuevo.setAttribute('style', (s ? s + '; ' : '') + 'text-align:' + align.toLowerCase());
      }
    }

    const cls = node.getAttribute('class');
    if (cls && /^(ct|txt|nt)$/.test(cls.trim())) {
      nuevo.setAttribute('class', cls.trim());
    }

    if (outTag === 'A') {
      const u = urlSegura(node.getAttribute('href'));
      if (u) {
        nuevo.setAttribute('href', u);
        if (/^https?:/i.test(u)) {
          nuevo.setAttribute('target', '_blank');
          nuevo.setAttribute('rel', 'noopener noreferrer');
        }
      }
    }

    for (let i = 0; i < node.childNodes.length; i++) {
      const hijo = limpiarNodo(node.childNodes[i], doc);
      if (hijo) nuevo.appendChild(hijo);
    }
    return nuevo;
  }

  function sanitizarHTML(html) {
    if (!html) return '';
    const parser = new DOMParser();
    const parsed = parser.parseFromString('<div>' + String(html) + '</div>', 'text/html');
    const raiz = parsed.body.firstChild;
    const out = document.createElement('div');
    if (!raiz) return '';
    for (let i = 0; i < raiz.childNodes.length; i++) {
      const limpio = limpiarNodo(raiz.childNodes[i], document);
      if (limpio) out.appendChild(limpio);
    }
    return out.innerHTML;
  }

  window.CursoSanitizer = { sanitizarHTML, limpiarStyle, urlSegura };
})();
