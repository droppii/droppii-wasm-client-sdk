// Keeps .engineering/workspace.json and the pull request check `ci` in step:
// CI runs the commands the workspace declares, and they prove something.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const workspace = JSON.parse(
  fs.readFileSync(path.join(root, '.engineering', 'workspace.json'), 'utf8'),
);
const ci = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
const component = workspace.components['droppii-wasm-client-sdk'];

describe('.engineering/workspace.json', () => {
  test('declares build and test as one bash command each', () => {
    for (const kind of ['build', 'test']) {
      expect(component[kind].slice(0, 2)).toEqual(['bash', '-c']);
      expect(component[kind]).toHaveLength(3);
    }
  });

  test('build lints without fixing and type-checks', () => {
    const build = component.build[2];
    expect(build).toContain('eslint ./src/');
    expect(build).not.toContain('--fix');
    expect(build).toContain('npm run typecheck');
    expect(build).toContain('npm run build');
  });

  test('test runs Jest once and fails when no test is found', () => {
    const test = component.test[2];
    expect(test).toContain('--ci');
    expect(test).not.toContain('--passWithNoTests');
    expect(test).not.toContain('--watch');
  });
});

describe('.github/workflows/ci.yml', () => {
  test('has the job `ci` on pull requests into main', () => {
    expect(ci).toMatch(/^on:\n {2}pull_request:\n {4}branches: \[main\]/m);
    expect(ci).toMatch(/^ {2}ci:$/m);
  });

  test('runs the build and test commands workspace.json declares', () => {
    for (const kind of ['build', 'test']) {
      expect(ci).toContain(
        `jq -r '.components["droppii-wasm-client-sdk"].${kind}[2]' .engineering/workspace.json`,
      );
    }
  });
});
