/**
 * Turn an ES module from node_modules into CommonJS for Jest, which cannot
 * load ES modules through `require`. linkedom needs packages that ship nothing
 * else; users do not meet this, because the package holds a bundle of them.
 */
const { transformSync } = require('esbuild');

module.exports = {
  process: (source, file) => ({
    code: transformSync(source, { format: 'cjs', target: 'node18', sourcefile: file }).code,
  }),
};
