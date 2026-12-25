import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {unzipSync} from 'fflate';
import {createHash} from 'node:crypto';
import {files, productionAsset} from '../../shared/release-web.mjs';

export function verifyAndroidAssets(apk) {
  const seen = new Set();
  const assets = unzipSync(readFileSync(apk), {filter: ({name}) => {
    if (!name.startsWith('assets/') || name.endsWith('/')) return false;
    if (/^assets\/dexopt\/baseline\.profm?$/.test(name)) return false;
    assert.ok(!seen.has(name), 'Duplicate APK asset: ' + name);
    seen.add(name);
    return true;
  }});
  assert.deepEqual([...seen].sort(), [...files,'integrity.json'].map(name => 'assets/web/' + name).sort());
  const hashes={};
  for (const name of files) {
    // Avoid printing file contents if a credential has leaked.
    assert.ok(productionAsset(name).equals(assets['assets/web/' + name]), 'Unexpected APK content: ' + name);
    hashes[name]=createHash('sha256').update(assets['assets/web/'+name]).digest('hex');
  }
  assert.equal(Buffer.from(assets['assets/web/integrity.json']).toString(),JSON.stringify(hashes));
  return files.length;
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  console.log('Verified Android web assets:', verifyAndroidAssets(process.argv[2]));
