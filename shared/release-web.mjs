import {lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const source = fileURLToPath(new URL('../web/', import.meta.url));
export const files = readFileSync(new URL('release-web.txt', import.meta.url), 'utf8').trim().split(/\r?\n/);
const forbidden = /(?:^|[./_-])(?:dev|debug|test|demo|mock|fixture|sample|preview|sandbox|backup|local)(?:[./_-]|$)/i;

export function validateAsset(name, data) {
  if (!/^(?:[a-z0-9_-]+\.(?:html|js|css)|assets\/brand\/[a-z0-9_-]+\.(?:png|svg|webmanifest))$/.test(name)
      || forbidden.test(name)) throw Error('Unexpected release file: ' + name);
  if (/GG_DEV_TEST_USERS|dev_test_users|dev_login|access_debug|demo_login|\/auth\/demo\/|gg_nav_debug|Admin@123|DEV_ONLY|-----BEGIN .*PRIVATE KEY-----/i.test(data.toString('utf8')))
    throw Error('Development content in release asset: ' + name);
}

export function productionAsset(name) {
  const path = join(source, name);
  if (!files.includes(name) || !lstatSync(path).isFile() || !realpathSync(path).startsWith(realpathSync(source) + sep))
    throw Error('Invalid web source: ' + name);
  let data = readFileSync(path);
  if (/\.(js|html)$/.test(name)) {
    let skip = false;
    const lines = data.toString('utf8').split('\n').filter(line => {
      const marker = /^(?:\/\/ (END_)?DEV_ONLY|<!-- (END_)?DEV_ONLY -->)$/.exec(line.trim());
      if (!marker) return !skip;
      if (skip !== Boolean(marker[1] || marker[2])) throw Error('Unbalanced development markers: ' + name);
      skip = !skip;
      return false;
    });
    if (skip) throw Error('Unclosed development block: ' + name);
    data = Buffer.from(lines.join('\n'));
  }
  validateAsset(name, data);
  return data;
}

export function packageWeb(destination) {
  // The build must create a fresh tree, never overlay last build's development files.
  mkdirSync(destination);
  for (const name of files) {
    const data = productionAsset(name);
    const target = join(destination, name);
    mkdirSync(join(target, '..'), {recursive:true});
    writeFileSync(target, data, {flag:'wx'});
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  packageWeb(resolve(process.argv[2]));
