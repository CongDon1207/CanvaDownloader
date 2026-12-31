// Zero-dependency pure-JS PDF 1.4 merger for Chrome Skia Page.printToPDF outputs.
// Runs locally in the extension's isolated world (and CommonJS for Node.js tests).
globalThis.CanvaPdfMerge = (() => {
  const UNSUPPORTED_MSG =
    'Định dạng PDF của Chrome không hỗ trợ gộp tự động. Hãy chuyển sang chế độ PDF Ảnh chất lượng cao.';

  const isWs = b => b === 0 || b === 9 || b === 10 || b === 12 || b === 13 || b === 32;
  const isDelim = b =>
    b === 40 || b === 41 || b === 60 || b === 62 ||
    b === 91 || b === 93 || b === 123 || b === 125 ||
    b === 47 || b === 37;

  function latin1ToBytes(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; ++i) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function bytesToLatin1(bytes, start = 0, end = bytes.length) {
    let out = '';
    const chunk = 8192;
    for (let i = start; i < end; i += chunk) {
      const slice = bytes.subarray(i, Math.min(end, i + chunk));
      out += String.fromCharCode.apply(null, slice);
    }
    return out;
  }

  function utf16beHex(str) {
    let hex = 'FEFF';
    for (let i = 0; i < str.length; ++i) {
      hex += str.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
    }
    return '<' + hex + '>';
  }

  function nextTag(index) {
    let n = index;
    let chars = '';
    for (let i = 0; i < 6; ++i) {
      chars = String.fromCharCode(65 + (n % 26)) + chars;
      n = Math.floor(n / 26);
    }
    return chars;
  }

  function bytesEqual(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; ++i) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function streamHashKey(bytes) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < bytes.length; ++i) {
      const v = bytes[i];
      h1 = Math.imul(h1 ^ v, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ ((v + i) & 0xff), 0x85ebca6b) >>> 0;
    }
    return bytes.length + ':' + h1.toString(16) + ':' + h2.toString(16);
  }

  function matchAscii(bytes, pos, word) {
    if (pos + word.length > bytes.length) return false;
    for (let i = 0; i < word.length; ++i) {
      if (bytes[pos + i] !== word.charCodeAt(i)) return false;
    }
    return true;
  }

  function skipWsComments(bytes, pos, limit = bytes.length) {
    while (pos < limit) {
      const b = bytes[pos];
      if (isWs(b)) {
        ++pos;
      } else if (b === 37) {
        while (pos < limit && bytes[pos] !== 10 && bytes[pos] !== 13) ++pos;
      } else {
        break;
      }
    }
    return pos;
  }

  function readToken(bytes, pos, limit = bytes.length) {
    pos = skipWsComments(bytes, pos, limit);
    if (pos >= limit) return null;
    const start = pos;
    const b = bytes[pos];

    // Dict delimiters << or >>, or hex string <...>
    if (b === 60) {
      if (pos + 1 < limit && bytes[pos + 1] === 60) {
        return { type: 'dictOpen', raw: '<<', start, end: pos + 2 };
      }
      ++pos;
      while (pos < limit && bytes[pos] !== 62) ++pos;
      if (pos >= limit) throw new Error(UNSUPPORTED_MSG);
      ++pos;
      return { type: 'hex', raw: bytesToLatin1(bytes, start, pos), start, end: pos };
    }
    if (b === 62) {
      if (pos + 1 < limit && bytes[pos + 1] === 62) {
        return { type: 'dictClose', raw: '>>', start, end: pos + 2 };
      }
      return { type: 'delim', raw: '>', start, end: pos + 1 };
    }

    // Array delimiters [ ]
    if (b === 91) return { type: 'arrOpen', raw: '[', start, end: pos + 1 };
    if (b === 93) return { type: 'arrClose', raw: ']', start, end: pos + 1 };

    // Literal string (...) with nested parens and backslash escapes preserved verbatim
    if (b === 40) {
      let depth = 1;
      ++pos;
      while (pos < limit && depth > 0) {
        const ch = bytes[pos];
        if (ch === 92) {
          pos += 2;
          continue;
        }
        if (ch === 40) ++depth;
        else if (ch === 41) --depth;
        ++pos;
      }
      if (depth !== 0) throw new Error(UNSUPPORTED_MSG);
      return { type: 'str', raw: bytesToLatin1(bytes, start, pos), start, end: pos };
    }

    // Name token /...
    if (b === 47) {
      ++pos;
      while (pos < limit && !isWs(bytes[pos]) && !isDelim(bytes[pos])) ++pos;
      return { type: 'name', raw: bytesToLatin1(bytes, start, pos), start, end: pos };
    }

    // Regular token (number or keyword)
    while (pos < limit && !isWs(bytes[pos]) && !isDelim(bytes[pos])) ++pos;
    const raw = bytesToLatin1(bytes, start, pos);
    if (/^[+-]?\d+$/.test(raw)) {
      return { type: 'int', raw, intVal: parseInt(raw, 10), start, end: pos };
    }
    if (/^[+-]?(?:\d+\.\d*|\.\d+)$/.test(raw)) {
      return { type: 'num', raw, start, end: pos };
    }
    return { type: 'kw', raw, start, end: pos };
  }

  function tokenizeValue(bytes, pos, stopAtKeywords) {
    const tokens = [];
    let depth = 0;
    let cur = pos;
    while (cur < bytes.length) {
      const tok = readToken(bytes, cur);
      if (!tok) break;
      if (depth === 0 && stopAtKeywords && tok.type === 'kw' && stopAtKeywords.has(tok.raw)) {
        return { tokens, endKeyword: tok.raw, endPos: tok.end };
      }
      tokens.push(tok);
      if (tok.type === 'dictOpen' || tok.type === 'arrOpen') ++depth;
      else if (tok.type === 'dictClose' || tok.type === 'arrClose') --depth;
      cur = tok.end;
      if (depth === 0 && !stopAtKeywords) {
        return { tokens, endKeyword: null, endPos: cur };
      }
    }
    return { tokens, endKeyword: null, endPos: cur };
  }

  // Skip one complete PDF value starting at tokens[idx] (handling nested dicts/arrays and N G R refs).
  function skipTokenValue(tokens, idx) {
    if (idx >= tokens.length) return idx;
    const tok = tokens[idx];
    if (tok.type === 'dictOpen' || tok.type === 'arrOpen') {
      let depth = 1;
      ++idx;
      while (idx < tokens.length && depth > 0) {
        if (tokens[idx].type === 'dictOpen' || tokens[idx].type === 'arrOpen') ++depth;
        else if (tokens[idx].type === 'dictClose' || tokens[idx].type === 'arrClose') --depth;
        ++idx;
      }
      return idx;
    }
    if (
      tok.type === 'int' &&
      idx + 2 < tokens.length &&
      tokens[idx + 1].type === 'int' &&
      tokens[idx + 2].type === 'kw' &&
      tokens[idx + 2].raw === 'R'
    ) {
      return idx + 3;
    }
    return idx + 1;
  }

  // Read top-level dictionary entries as array of { key, valStart, valEnd }.
  function topLevelDictEntries(tokens) {
    if (!tokens.length || tokens[0].type !== 'dictOpen') return null;
    const entries = [];
    let i = 1;
    while (i < tokens.length) {
      if (tokens[i].type === 'dictClose') break;
      if (tokens[i].type !== 'name') break;
      const key = tokens[i].raw;
      const valStart = i + 1;
      const valEnd = skipTokenValue(tokens, valStart);
      entries.push({ key, valStart, valEnd });
      i = valEnd;
    }
    return entries;
  }

  function findDictEntry(tokens, keyName) {
    const entries = topLevelDictEntries(tokens);
    if (!entries) return null;
    return entries.find(e => e.key === keyName) || null;
  }

  function readRefAt(tokens, idx, endIdx) {
    if (
      endIdx - idx === 3 &&
      tokens[idx].type === 'int' &&
      tokens[idx + 1].type === 'int' &&
      tokens[idx + 2].type === 'kw' &&
      tokens[idx + 2].raw === 'R'
    ) {
      return tokens[idx].intVal;
    }
    return null;
  }

  function parsePdf(bytes) {
    if (!(bytes instanceof Uint8Array)) {
      bytes = new Uint8Array(bytes);
    }
    const tailLen = Math.min(bytes.length, 2048);
    const tail = bytesToLatin1(bytes, bytes.length - tailLen, bytes.length);
    const sxIdx = tail.lastIndexOf('startxref');
    if (sxIdx < 0) throw new Error(UNSUPPORTED_MSG);
    const sxMatch = tail.slice(sxIdx + 9).match(/^\s*(\d+)/);
    if (!sxMatch) throw new Error(UNSUPPORTED_MSG);

    const offsets = new Map();
    const visitedXref = new Set();
    let rootId = null;
    let xrefOffset = parseInt(sxMatch[1], 10);

    while (xrefOffset != null && !visitedXref.has(xrefOffset)) {
      visitedXref.add(xrefOffset);
      let pos = skipWsComments(bytes, xrefOffset);
      if (!matchAscii(bytes, pos, 'xref')) {
        throw new Error(UNSUPPORTED_MSG);
      }
      pos += 4;
      while (pos < bytes.length) {
        pos = skipWsComments(bytes, pos);
        if (matchAscii(bytes, pos, 'trailer')) {
          pos += 7;
          break;
        }
        const firstTok = readToken(bytes, pos);
        if (!firstTok || firstTok.type !== 'int') throw new Error(UNSUPPORTED_MSG);
        const countTok = readToken(bytes, firstTok.end);
        if (!countTok || countTok.type !== 'int') throw new Error(UNSUPPORTED_MSG);
        pos = countTok.end;
        const first = firstTok.intVal;
        const count = countTok.intVal;
        for (let i = 0; i < count; ++i) {
          const offTok = readToken(bytes, pos);
          const genTok = offTok && readToken(bytes, offTok.end);
          const flagTok = genTok && readToken(bytes, genTok.end);
          if (!offTok || !genTok || !flagTok || offTok.type !== 'int') {
            throw new Error(UNSUPPORTED_MSG);
          }
          pos = flagTok.end;
          const objId = first + i;
          // Newer xref sections take precedence over /Prev chains.
          if (!offsets.has(objId)) {
            if (flagTok.raw === 'n') offsets.set(objId, offTok.intVal);
            else offsets.set(objId, -1);
          }
        }
      }

      const trailerVal = tokenizeValue(bytes, pos, null);
      if (rootId == null) {
        const rootEntry = findDictEntry(trailerVal.tokens, '/Root');
        if (rootEntry) rootId = readRefAt(trailerVal.tokens, rootEntry.valStart, rootEntry.valEnd);
      }
      const prevEntry = findDictEntry(trailerVal.tokens, '/Prev');
      if (prevEntry && prevEntry.valEnd - prevEntry.valStart === 1 && trailerVal.tokens[prevEntry.valStart].type === 'int') {
        xrefOffset = trailerVal.tokens[prevEntry.valStart].intVal;
      } else {
        xrefOffset = null;
      }
    }

    if (rootId == null) throw new Error(UNSUPPORTED_MSG);

    const objCache = new Map();
    const stopSet = new Set(['stream', 'endobj']);

    function parseObject(id) {
      if (objCache.has(id)) return objCache.get(id);
      const off = offsets.get(id);
      if (off == null || off < 0) return null;
      let pos = skipWsComments(bytes, off);
      const numTok = readToken(bytes, pos);
      const genTok = numTok && readToken(bytes, numTok.end);
      const kwTok = genTok && readToken(bytes, genTok.end);
      if (!numTok || !genTok || !kwTok || kwTok.raw !== 'obj') {
        throw new Error(UNSUPPORTED_MSG);
      }
      const { tokens, endKeyword, endPos } = tokenizeValue(bytes, kwTok.end, stopSet);
      let streamBytes = null;
      if (endKeyword === 'stream') {
        let sStart = endPos;
        if (bytes[sStart] === 13 && bytes[sStart + 1] === 10) sStart += 2;
        else if (bytes[sStart] === 10 || bytes[sStart] === 13) sStart += 1;
        else throw new Error(UNSUPPORTED_MSG);

        const lenEntry = findDictEntry(tokens, '/Length');
        if (!lenEntry) throw new Error(UNSUPPORTED_MSG);
        let len = null;
        if (lenEntry.valEnd - lenEntry.valStart === 1 && tokens[lenEntry.valStart].type === 'int') {
          len = tokens[lenEntry.valStart].intVal;
        } else {
          const lenRef = readRefAt(tokens, lenEntry.valStart, lenEntry.valEnd);
          if (lenRef != null) {
            const lenObj = parseObject(lenRef);
            if (lenObj && lenObj.tokens.length === 1 && lenObj.tokens[0].type === 'int') {
              len = lenObj.tokens[0].intVal;
            }
          }
        }
        if (len == null || len < 0 || sStart + len > bytes.length) {
          throw new Error(UNSUPPORTED_MSG);
        }
        streamBytes = bytes.subarray(sStart, sStart + len);
      }
      const obj = { id, tokens, streamBytes };
      objCache.set(id, obj);
      return obj;
    }

    function collectPages(nodeId, out, seen) {
      if (seen.has(nodeId)) return;
      seen.add(nodeId);
      const obj = parseObject(nodeId);
      if (!obj) return;
      const typeEntry = findDictEntry(obj.tokens, '/Type');
      const typeName = typeEntry && obj.tokens[typeEntry.valStart]?.raw;
      if (typeName === '/Page') {
        out.push(nodeId);
        return;
      }
      const kidsEntry = findDictEntry(obj.tokens, '/Kids');
      if (!kidsEntry) return;
      const kids = obj.tokens;
      for (let i = kidsEntry.valStart; i < kidsEntry.valEnd; ++i) {
        if (
          kids[i].type === 'int' &&
          i + 2 < kidsEntry.valEnd &&
          kids[i + 1].type === 'int' &&
          kids[i + 2].type === 'kw' &&
          kids[i + 2].raw === 'R'
        ) {
          collectPages(kids[i].intVal, out, seen);
          i += 2;
        }
      }
    }

    const rootObj = parseObject(rootId);
    if (!rootObj) throw new Error(UNSUPPORTED_MSG);
    const pagesEntry = findDictEntry(rootObj.tokens, '/Pages');
    const pagesId = pagesEntry && readRefAt(rootObj.tokens, pagesEntry.valStart, pagesEntry.valEnd);
    if (pagesId == null) throw new Error(UNSUPPORTED_MSG);

    const pageIds = [];
    collectPages(pagesId, pageIds, new Set());
    if (!pageIds.length) throw new Error(UNSUPPORTED_MSG);

    return { parseObject, pageIds };
  }

  function needsSpace(prevKind, nextKind) {
    if (!prevKind) return false;
    const selfDelim = k =>
      k === 'dictOpen' || k === 'dictClose' || k === 'arrOpen' || k === 'arrClose' ||
      k === 'str' || k === 'hex';
    if (nextKind === 'name') return false;
    if (selfDelim(prevKind) || selfDelim(nextKind)) return false;
    return true;
  }

  function isImageDict(tokens) {
    const sub = findDictEntry(tokens, '/Subtype');
    return !!(sub && tokens[sub.valStart]?.raw === '/Image');
  }

  function isIccProfileDict(tokens) {
    if (findDictEntry(tokens, '/Type') || findDictEntry(tokens, '/Subtype')) return false;
    const n = findDictEntry(tokens, '/N');
    return !!(n && n.valEnd - n.valStart === 1 && tokens[n.valStart].type === 'int');
  }

  async function merge(pdfByteArrays, title = '', checkpoint = () => {}) {
    if (!pdfByteArrays?.length) throw new Error('Không có trang PDF để gộp.');

    const hasTitle = Boolean(title && String(title).trim());
    // Runtime in the extension, same source of truth in Node's test harness.
    const version = globalThis.chrome?.runtime?.getManifest?.().version ??
      (typeof module !== 'undefined' && module.exports ? require('./manifest.json').version : '');
    const producer = 'Canva Downloader' + (version ? ' ' + version : '');
    const catalogId = 1;
    const pagesRootId = 2;
    const infoId = 3;
    const outObjects = new Map(); // id -> { body: string, streamBytes: Uint8Array|null }
    let nextId = 4;
    const pageKids = [];

    let subsetCounter = 0;
    const streamDedup = new Map(); // hashKey -> Array<{ newId, body, streamBytes }>

    const STRIP_PAGE_KEYS = new Set(['/Parent', '/StructParents', '/Tabs', '/B']);

    for (let pIdx = 0; pIdx < pdfByteArrays.length; ++pIdx) {
      await checkpoint();
      const doc = parsePdf(pdfByteArrays[pIdx]);
      const idMap = new Map();
      const tagMap = new Map();
      const visiting = new Set();

      function remapName(rawName) {
        const m = rawName.match(/^\/([A-Z]{6})\+(.+)$/);
        if (!m) return rawName;
        const fullKey = m[1] + '+' + m[2];
        let tag = tagMap.get(fullKey);
        if (!tag) {
          tag = nextTag(subsetCounter++);
          tagMap.set(fullKey, tag);
        }
        return '/' + tag + '+' + m[2];
      }

      function serializeTokens(tokens, isPageRoot, hasStream) {
        let out = '';
        let prevKind = null;
        let depth = 0;
        let i = 0;

        const emit = (text, kind) => {
          if (needsSpace(prevKind, kind)) out += ' ';
          out += text;
          prevKind = kind;
        };

        while (i < tokens.length) {
          const tok = tokens[i];

          // Top-level dictionary key filtering/rewriting
          if (depth === 1 && tokens[0].type === 'dictOpen' && tok.type === 'name') {
            if (isPageRoot && STRIP_PAGE_KEYS.has(tok.raw)) {
              i = skipTokenValue(tokens, i + 1);
              continue;
            }
            if (hasStream && tok.raw === '/Length') {
              const valEnd = skipTokenValue(tokens, i + 1);
              const valRef = readRefAt(tokens, i + 1, valEnd);
              if (valRef != null) {
                emit('/Length', 'name');
                emit(String(hasStream.length), 'int');
                i = valEnd;
                continue;
              }
            }
          }

          // Inject /Parent 2 0 R before closing page root dict
          if (isPageRoot && depth === 1 && tok.type === 'dictClose') {
            emit('/Parent', 'name');
            emit(pagesRootId + ' 0 R', 'ref');
          }

          // Indirect reference triple: INT INT R
          if (
            tok.type === 'int' &&
            i + 2 < tokens.length &&
            tokens[i + 1].type === 'int' &&
            tokens[i + 2].type === 'kw' &&
            tokens[i + 2].raw === 'R'
          ) {
            const targetNewId = copyObject(tok.intVal, false);
            if (targetNewId != null) emit(targetNewId + ' 0 R', 'ref');
            else emit('null', 'kw');
            i += 3;
            continue;
          }

          if (tok.type === 'dictOpen' || tok.type === 'arrOpen') ++depth;
          else if (tok.type === 'dictClose' || tok.type === 'arrClose') --depth;

          if (tok.type === 'name') {
            emit(remapName(tok.raw), 'name');
          } else {
            emit(tok.raw, tok.type);
          }
          ++i;
        }
        return out;
      }

      function copyObject(oldId, isPageRoot) {
        if (idMap.has(oldId)) return idMap.get(oldId);
        const obj = doc.parseObject(oldId);
        if (!obj) return null;

        // Deduplicate identical image XObjects and ICC color profiles across slides
        if (
          !isPageRoot &&
          obj.streamBytes &&
          (isImageDict(obj.tokens) || isIccProfileDict(obj.tokens)) &&
          !visiting.has(oldId)
        ) {
          visiting.add(oldId);
          const body = serializeTokens(obj.tokens, false, obj.streamBytes);
          visiting.delete(oldId);

          const key = streamHashKey(obj.streamBytes);
          const bucket = streamDedup.get(key);
          if (bucket) {
            for (const entry of bucket) {
              if (entry.body === body && bytesEqual(entry.streamBytes, obj.streamBytes)) {
                idMap.set(oldId, entry.newId);
                return entry.newId;
              }
            }
          }
          const newId = nextId++;
          idMap.set(oldId, newId);
          outObjects.set(newId, { body, streamBytes: obj.streamBytes });
          if (bucket) bucket.push({ newId, body, streamBytes: obj.streamBytes });
          else streamDedup.set(key, [{ newId, body, streamBytes: obj.streamBytes }]);
          return newId;
        }

        // Allocate and map before recursing to break reference cycles safely
        const newId = nextId++;
        idMap.set(oldId, newId);
        const body = serializeTokens(obj.tokens, isPageRoot, obj.streamBytes);
        outObjects.set(newId, { body, streamBytes: obj.streamBytes });
        return newId;
      }

      for (const oldPageId of doc.pageIds) {
        const newPageId = copyObject(oldPageId, true);
        if (newPageId != null) pageKids.push(newPageId);
      }
    }

    if (!pageKids.length) throw new Error('Không tìm thấy trang hợp lệ để gộp.');

    outObjects.set(catalogId, {
      body: `<</Type /Catalog /Pages ${pagesRootId} 0 R /ViewerPreferences <</DisplayDocTitle true>>>>`,
      streamBytes: null
    });
    outObjects.set(pagesRootId, {
      body: `<</Type /Pages /Count ${pageKids.length} /Kids [${pageKids.map(id => id + ' 0 R').join(' ')}]>>`,
      streamBytes: null
    });
    outObjects.set(infoId, {
      body: '<<' + (hasTitle ? '/Title ' + utf16beHex(String(title).trim()) + ' ' : '') +
        '/Producer (' + producer + ')>>',
      streamBytes: null
    });

    const chunks = [];
    const offsets = new Array(nextId).fill(0);
    let size = 0;

    function pushBytes(arr) {
      chunks.push(arr);
      size += arr.byteLength;
    }
    function pushLatin1(str) {
      pushBytes(latin1ToBytes(str));
    }

    pushLatin1('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    for (let id = 1; id < nextId; ++id) {
      const obj = outObjects.get(id);
      if (!obj) continue;
      offsets[id] = size;
      pushLatin1(id + ' 0 obj\n' + obj.body + '\n');
      if (obj.streamBytes) {
        pushLatin1('stream\n');
        pushBytes(obj.streamBytes);
        pushLatin1('\nendstream\n');
      }
      pushLatin1('endobj\n');
    }

    const xrefOffset = size;
    let xref = 'xref\n0 ' + nextId + '\n0000000000 65535 f \n';
    for (let id = 1; id < nextId; ++id) {
      if (outObjects.has(id)) {
        xref += String(offsets[id]).padStart(10, '0') + ' 00000 n \n';
      } else {
        xref += '0000000000 65535 f \n';
      }
    }
    xref += 'trailer\n<</Size ' + nextId + ' /Root ' + catalogId + ' 0 R' +
      ' /Info ' + infoId + ' 0 R' +
      '>>\nstartxref\n' + xrefOffset + '\n%%EOF\n';
    pushLatin1(xref);

    return new Blob(chunks, { type: 'application/pdf' });
  }

  return { merge };
})();

if (typeof module !== 'undefined') module.exports = globalThis.CanvaPdfMerge;
