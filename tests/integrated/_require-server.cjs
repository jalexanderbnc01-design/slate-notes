'use strict';

const fs = require('node:fs');
const path = require('node:path');

function firstExisting(candidates) {
  return candidates.find((candidate) => fs.existsSync(candidate));
}

const pathAuthorityPath = firstExisting([
  path.resolve(__dirname, '..', 'core', 'path-authority.js'),
  path.resolve(__dirname, '..', 'Slate', 'core', 'path-authority.js'),
  path.resolve(__dirname, '..', '..', 'Slate', 'core', 'path-authority.js'),
  'E:\\slate\\Slate\\core\\path-authority.js',
]);

if (!pathAuthorityPath) {
  throw new Error('Unable to locate Slate path authority from canonical tests.');
}

const slatePaths = require(pathAuthorityPath);

function requireServerModule(modulePath) {
  return require(slatePaths.fromServer(modulePath));
}

requireServerModule.paths = slatePaths;

module.exports = requireServerModule;
