import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

/** After the build, writes dist/sw.js from sw/sw.template.js with the file list and a build id. */
export function swPlugin() {
  let outDir = 'dist';
  return {
    name: 'write-service-worker',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      // Demo videos are fetched only when tapped, so they stay out of the install download.
      const files = walk(outDir).filter((f) => !f.endsWith('sw.js') && !f.endsWith('.mp4'));
      const hash = createHash('sha1');
      for (const f of files.sort()) { hash.update(relative(outDir, f)); hash.update(readFileSync(f)); }
      const urls = ['./', ...files.map((f) => relative(outDir, f).split(sep).join('/'))];
      const tpl = readFileSync('sw/sw.template.js', 'utf8')
        .replace('__BUILD_ID__', hash.digest('hex').slice(0, 12))
        .replace('__PRECACHE__', JSON.stringify(urls));
      writeFileSync(join(outDir, 'sw.js'), tpl);
    },
  };
}
