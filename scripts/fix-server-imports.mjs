// Post-process dist-server/*.js: the TS sources use extensionless relative
// imports (bundler resolution), but Node ESM requires explicit `.js`.
// Rewrites `from './foo'` / `from '../foo/bar'` to add the extension.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../dist-server/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (entry.name.endsWith('.js')) {
      const src = readFileSync(p, 'utf8');
      const out = src.replace(
        /(\bfrom\s*|^\s*import\s*|import\s*\()(['"])(\.[^'"]+)(\2)/gm,
        (m, pre, q, spec, q2) => {
          if (/\.(js|mjs|cjs|json)$/.test(spec)) return m;
          return `${pre}${q}${spec}.js${q2}`;
        },
      );
      if (out !== src) writeFileSync(p, out);
    }
  }
}

walk(root);
console.log('dist-server imports rewritten');
