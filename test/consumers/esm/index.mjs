// FR-041 (a): ESM consumer of the packed tarball.
import { VERSION } from '@dnmitev/stralfors-sdk';

if (typeof VERSION !== 'string' || VERSION.length === 0) {
  console.error('FR-041: VERSION missing from ESM build');
  process.exit(1);
}
console.log(VERSION);
