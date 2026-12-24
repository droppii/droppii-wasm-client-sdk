// Compiles TypeScript for Jest with the repository's own `typescript`, so the
// tests need no extra dependency. It only transpiles: it does not check types.
const ts = require('typescript');
const { compilerOptions } = require('../../tsconfig.json');

module.exports = {
  process(source, fileName) {
    return ts.transpileModule(source, {
      fileName,
      compilerOptions: {
        target: compilerOptions.target,
        module: 'commonjs',
        esModuleInterop: true,
        inlineSourceMap: true,
        inlineSources: true,
      },
    }).outputText;
  },
};
