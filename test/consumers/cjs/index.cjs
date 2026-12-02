// FR-041 (a): CommonJS consumer of the packed tarball.
const { VERSION } = require('@dnmitev/stralfors-sdk');

if (typeof VERSION !== 'string' || VERSION.length === 0) {
  console.error('FR-041: VERSION missing from CommonJS build');
  process.exit(1);
}
console.log(VERSION);
