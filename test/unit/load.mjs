// Evaluate app source files (concatenated, like build.mjs does) in this realm and return named declarations.
// The app files share one scope in the bundle; here they share one function scope. Globals the files expect
// (window, hT, PAL_N …) are passed in as parameters.
import { readFileSync } from 'node:fs';

export function load(files, names, globals = {}) {
  const src = files.map(f => readFileSync(new URL('../../src/' + f, import.meta.url), 'utf8')).join('\n');
  const keys = Object.keys(globals);
  const fn = new Function(...keys, `'use strict';\n${src}\n;return { ${names.join(', ')} };`);
  return fn(...keys.map(k => globals[k]));
}
