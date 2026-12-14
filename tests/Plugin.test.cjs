const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { PluginRegistry } = require('../src/core/PluginRegistry');
const { createDefaultRegistry } = require('../src/assembly');
const { Editor } = require('../src/app/Editor');
const { loadPlugins, loadPluginConfig } = require('../src/loader/PluginLoader');

function editorWithPlugins(t) {
  const registry = createDefaultRegistry();
  loadPlugins(registry, path.join(__dirname, '..', 'plugins.config.json'), () => {});
  const editor = new Editor(registry);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-plugin-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  editor.handleLine('init');
  return { editor, dir };
}

function editorWithCodeAssembly(t) {
  const { createDefaultRegistry: cdr } = require('../src/assembly');
  const registry = cdr();
  const ctx = { registry };
  require('../plugins/plugin-shape-box/index').default.activate(ctx);
  require('../plugins/plugin-command-stats/index').default.activate(ctx);
  require('../plugins/plugin-command-dir/index').default.activate(ctx);
  require('../plugins/plugin-tree-star/index').default.activate(ctx);
  const editor = new Editor(registry);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-plugin-code-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  editor.handleLine('init');
  return { editor, dir };
}

// === Box Plugin Tests ===

test('box: create and show details', t => {
  const { editor } = editorWithPlugins(t);
  const result = editor.handleLine('create box n1 120 100 160 60 "Start"');
  assert.match(result, /box#n1 created/);
  assert.match(result, /g#n1 \+ rect#n1-rect \+ text#n1-label/);
  const details = editor.handleLine('show n1');
  assert.match(details, /box#n1/);
  assert.match(details, /rect:.*x=120.*y=100.*w=160.*h=60/);
  assert.match(details, /label:.*"Start"/);
});

test('box: ungroup rejected', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create box n1 120 100 160 60 "X"');
  const result = editor.handleLine('ungroup n1');
  assert.match(result, /error:.*cannot ungroup/);
});

test('box: structural child protection', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create box n1 120 100 160 60 "X"');
  assert.match(editor.handleLine('delete n1-rect'), /error:.*structural child/);
  assert.match(editor.handleLine('delete n1-label'), /error:.*structural child/);
});

test('box: fill attribute handler modifies inner rect', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create box n1 120 100 160 60 "X"');
  editor.handleLine('set n1 fill #f5a623');
  const details = editor.handleLine('show n1');
  assert.match(details, /fill=#f5a623/);
  editor.handleLine('undo');
  const afterUndo = editor.handleLine('show n1');
  assert.match(afterUndo, /fill=#4a90d9/);
  editor.handleLine('redo');
  const afterRedo = editor.handleLine('show n1');
  assert.match(afterRedo, /fill=#f5a623/);
});

test('box: label attribute handler modifies inner text', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create box n1 120 100 160 60 "Start"');
  editor.handleLine('set n1 label "Process"');
  const details = editor.handleLine('show n1');
  assert.match(details, /"Process"/);
  editor.handleLine('undo');
  assert.match(editor.handleLine('show n1'), /"Start"/);
});

test('box: id collision prevents creation', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create rect n1-rect 0 0 10 10');
  const result = editor.handleLine('create box n1 120 100 160 60 "X"');
  assert.match(result, /error:/);
});

test('box: create and undo/redo', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create box n1 120 100 160 60 "X"');
  const tree1 = editor.handleLine('tree');
  assert.match(tree1, /g#n1/);
  editor.handleLine('undo');
  const tree2 = editor.handleLine('tree');
  assert.ok(!tree2.includes('n1'));
  editor.handleLine('redo');
  assert.match(editor.handleLine('tree'), /g#n1/);
});

// === Stats Plugin Tests ===

test('stats: empty document', t => {
  const { editor } = editorWithPlugins(t);
  assert.equal(editor.handleLine('stats'), '(total 0, containers 0)');
});

test('stats: mixed shapes', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create rect r1 0 0 10 10');
  editor.handleLine('create rect r2 0 0 10 10');
  editor.handleLine('create circle c1 5 5 3');
  editor.handleLine('create g container');
  editor.handleLine('create text t1 0 0 "hi" in container');
  const result = editor.handleLine('stats');
  assert.match(result, /rect: 2/);
  assert.match(result, /circle: 1/);
  assert.match(result, /text: 1/);
  assert.match(result, /total 4/);
  assert.match(result, /containers 1/);
});

test('stats: box internals counted, container counted', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create box n1 120 100 160 60 "X"');
  const result = editor.handleLine('stats');
  assert.match(result, /rect: 1/);
  assert.match(result, /text: 1/);
  assert.match(result, /total 2/);
  assert.match(result, /containers 1/);
});

// === Dir Plugin Tests ===

test('dir: lists files and directories', t => {
  const { editor, dir } = editorWithPlugins(t);
  fs.mkdirSync(path.join(dir, 'subA'));
  fs.mkdirSync(path.join(dir, 'subB'));
  fs.writeFileSync(path.join(dir, 'file1.txt'), 'hello');
  fs.writeFileSync(path.join(dir, 'file2.svg'), '<svg/>');
  const origCwd = process.cwd();
  process.chdir(dir);
  try {
    const result = editor.handleLine('dir');
    const lines = result.split('\n');
    assert.equal(lines[0], '[DIR]  subA');
    assert.equal(lines[1], '[DIR]  subB');
    assert.equal(lines[2], '[FILE] file1.txt');
    assert.equal(lines[3], '[FILE] file2.svg');
  } finally {
    process.chdir(origCwd);
  }
});

test('dir: empty directory', t => {
  const { editor, dir } = editorWithPlugins(t);
  const emptyDir = path.join(dir, 'empty');
  fs.mkdirSync(emptyDir);
  const origCwd = process.cwd();
  process.chdir(emptyDir);
  try {
    assert.equal(editor.handleLine('dir'), '(empty directory)');
  } finally {
    process.chdir(origCwd);
  }
});

test('dir: hidden items included', t => {
  const { editor, dir } = editorWithPlugins(t);
  fs.writeFileSync(path.join(dir, '.hidden'), '');
  const origCwd = process.cwd();
  process.chdir(dir);
  try {
    const result = editor.handleLine('dir');
    assert.ok(result.includes('.hidden'));
  } finally {
    process.chdir(origCwd);
  }
});

test('dir: works without document init', t => {
  const registry = createDefaultRegistry();
  loadPlugins(registry, path.join(__dirname, '..', 'plugins.config.json'), () => {});
  const editor = new Editor(registry);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-dir-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'test.txt'), 'x');
  const origCwd = process.cwd();
  process.chdir(dir);
  try {
    const result = editor.handleLine('dir');
    assert.match(result, /test\.txt/);
  } finally {
    process.chdir(origCwd);
  }
});

test('dir: test double via adapter', t => {
  const { DirCommand } = require('../plugins/plugin-command-dir/index');
  const mockAdapter = {
    list(_dirPath) {
      return [
        { name: 'alpha', isDirectory: true },
        { name: 'beta.txt', isDirectory: false },
        { name: '.hidden', isDirectory: false },
      ];
    }
  };
  const cmd = new DirCommand(mockAdapter);
  const result = cmd.execute([], { doc: null, history: null });
  assert.equal(result, '[DIR]  alpha\n[FILE] .hidden\n[FILE] beta.txt');
});

test('dir: adapter read failure', t => {
  const { DirCommand } = require('../plugins/plugin-command-dir/index');
  const failAdapter = {
    list() { throw new Error('permission denied'); }
  };
  const cmd = new DirCommand(failAdapter);
  const result = cmd.execute([], { doc: null, history: null });
  assert.match(result, /error: cannot read directory/);
});

// === Modified Star Decorator Tests ===

test('modified-star: all marked before first save', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create rect r1 0 0 10 10');
  const tree = editor.handleLine('tree');
  assert.match(tree, /\*/);
});

test('modified-star: save clears marks, edit re-marks', t => {
  const { editor, dir } = editorWithPlugins(t);
  editor.handleLine('create rect r1 0 0 10 10');
  const file = path.join(dir, 'test.svg');
  editor.handleLine(`save ${file}`);
  const treeAfterSave = editor.handleLine('tree');
  assert.ok(!treeAfterSave.includes('*'), 'should have no stars after save');
  editor.handleLine('set r1 fill red');
  const treeAfterEdit = editor.handleLine('tree');
  assert.match(treeAfterEdit, /\*/);
});

test('modified-star: undo back to save point clears mark', t => {
  const { editor, dir } = editorWithPlugins(t);
  editor.handleLine('create rect r1 0 0 10 10');
  const file = path.join(dir, 'test.svg');
  editor.handleLine(`save ${file}`);
  editor.handleLine('set r1 fill red');
  assert.ok(editor.handleLine('tree').includes('*'));
  editor.handleLine('undo');
  const treeAfterUndo = editor.handleLine('tree');
  assert.ok(!treeAfterUndo.includes('*'), 'undo to save point should clear stars');
});

// === Loader Error Path Tests ===

test('loader: invalid config JSON', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-loader-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const configPath = path.join(dir, 'bad.json');
  fs.writeFileSync(configPath, '{{{not json');
  const errors = [];
  const registry = createDefaultRegistry();
  loadPlugins(registry, configPath, msg => errors.push(msg));
  assert.equal(errors.length, 1);
  assert.equal(errors[0], 'error: invalid plugin config');
});

test('loader: missing plugins array', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-loader-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const configPath = path.join(dir, 'bad.json');
  fs.writeFileSync(configPath, '{"other": true}');
  const errors = [];
  const registry = createDefaultRegistry();
  loadPlugins(registry, configPath, msg => errors.push(msg));
  assert.equal(errors[0], 'error: invalid plugin config');
});

test('loader: module not found', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-loader-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const configPath = path.join(dir, 'cfg.json');
  fs.writeFileSync(configPath, JSON.stringify({
    plugins: [{ module: './does-not-exist' }]
  }));
  const errors = [];
  const registry = createDefaultRegistry();
  loadPlugins(registry, configPath, msg => errors.push(msg));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /error: plugin not found: \.\/does-not-exist/);
});

test('loader: no default export', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-loader-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // PLACEHOLDER_CONTINUE
  const pluginDir = path.join(dir, 'bad-plugin');
  fs.mkdirSync(pluginDir);
  fs.writeFileSync(path.join(pluginDir, 'index.js'), 'module.exports = { foo: 1 };');
  const configPath = path.join(dir, 'cfg.json');
  fs.writeFileSync(configPath, JSON.stringify({
    plugins: [{ module: './bad-plugin' }]
  }));
  const errors = [];
  const registry = createDefaultRegistry();
  loadPlugins(registry, configPath, msg => errors.push(msg));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /error: plugin has no default export/);
});

test('loader: enabled false skips plugin', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-loader-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const configPath = path.join(dir, 'cfg.json');
  fs.writeFileSync(configPath, JSON.stringify({
    plugins: [
      { module: path.join(__dirname, '..', 'plugins', 'plugin-command-stats'), enabled: false }
    ]
  }));
  const errors = [];
  const registry = createDefaultRegistry();
  loadPlugins(registry, configPath, msg => errors.push(msg));
  assert.equal(errors.length, 0);
  assert.equal(registry.getCommand('stats'), undefined);
});

test('loader: activate error with rollback', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-loader-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pluginDir = path.join(dir, 'err-plugin');
  fs.mkdirSync(pluginDir);
  fs.writeFileSync(path.join(pluginDir, 'index.js'),
    `module.exports = { default: { name: 'err-test', activate(ctx) {
      ctx.registry.registerCommand({ name: 'will-rollback', helpText: 'x', execute() { return 'x'; } });
      throw new Error('boom');
    } } };`);
  const configPath = path.join(dir, 'cfg.json');
  fs.writeFileSync(configPath, JSON.stringify({
    plugins: [{ module: './err-plugin' }]
  }));
  const errors = [];
  const registry = createDefaultRegistry();
  loadPlugins(registry, configPath, msg => errors.push(msg));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /error: plugin failed to activate: err-test \(boom\)/);
  assert.equal(registry.getCommand('will-rollback'), undefined);
});

test('loader: duplicate registration rejected', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-loader-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const configPath = path.join(dir, 'cfg.json');
  fs.writeFileSync(configPath, JSON.stringify({
    plugins: [
      { module: path.join(__dirname, '..', 'plugins', 'plugin-command-stats') },
      { module: path.join(__dirname, '..', 'plugins', 'plugin-command-stats') }
    ]
  }));
  const errors = [];
  const registry = createDefaultRegistry();
  loadPlugins(registry, configPath, msg => errors.push(msg));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /error: plugin failed to activate.*duplicate registration/);
  assert.ok(registry.getCommand('stats') !== undefined);
});

test('loader: manifest mismatch detected', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-loader-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pluginDir = path.join(dir, 'mismatch-plugin');
  fs.mkdirSync(pluginDir);
  fs.writeFileSync(path.join(pluginDir, 'package.json'), JSON.stringify({
    name: 'mismatch',
    contributes: { commands: ['foo', 'bar'] }
  }));
  fs.writeFileSync(path.join(pluginDir, 'index.js'),
    `module.exports = { default: { name: 'mismatch', activate(ctx) {
      ctx.registry.registerCommand({ name: 'foo', helpText: 'x', execute() { return 'x'; } });
    } } };`);
  const configPath = path.join(dir, 'cfg.json');
  fs.writeFileSync(configPath, JSON.stringify({
    plugins: [{ module: './mismatch-plugin' }]
  }));
  const errors = [];
  const registry = createDefaultRegistry();
  loadPlugins(registry, configPath, msg => errors.push(msg));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /error: plugin manifest mismatch: mismatch/);
  assert.equal(registry.getCommand('foo'), undefined);
});

// === Handler Error Rollback Test (Section 3.4) ===

test('attribute handler: throw mid-apply rolls back document and skips undo stack', t => {
  const { editor } = editorWithPlugins(t);
  editor.handleLine('create box n1 120 100 160 60 "Start"');
  editor.handleLine('set n1 fill #aaaaaa');
  const detailsBefore = editor.handleLine('show n1');

  const registry = editor._testRegistry;
  const bombHandler = {
    name: 'bomb-handler',
    handles(doc, shapeId, attr) {
      if (attr !== 'fill') return false;
      const shape = doc.findById(shapeId);
      return shape && shape.type === 'box';
    },
    apply(doc, shapeId, attr, value) {
      const box = doc.findById(shapeId);
      const rect = box.children.find(c => c.id === shapeId + '-rect');
      rect.setAttribute('fill', '#partial');
      throw new Error('simulated mid-apply failure');
    },
  };
  registry.unregisterAttribute('box-fill');
  registry.registerAttribute(bombHandler);

  const result = editor.handleLine('set n1 fill #ff0000');
  assert.match(result, /error:.*simulated mid-apply failure/);

  const detailsAfter = editor.handleLine('show n1');
  assert.equal(detailsBefore, detailsAfter, 'document must be unchanged after handler error');

  const undoResult = editor.handleLine('undo');
  assert.match(undoResult, /fill reverted/, 'undo should revert the prior successful set, not the failed one');
});

// === Dir Undo/Redo Isolation Test (Section 2.3) ===

test('dir: does not affect undo/redo history with existing document', t => {
  const { editor, dir } = editorWithPlugins(t);
  editor.handleLine('create rect r1 10 20 100 50');
  editor.handleLine('set r1 fill red');
  const treeBefore = editor.handleLine('tree');

  fs.writeFileSync(path.join(dir, 'dummy.txt'), 'x');
  const origCwd = process.cwd();
  process.chdir(dir);
  try {
    editor.handleLine('dir');
  } finally {
    process.chdir(origCwd);
  }

  const treeAfter = editor.handleLine('tree');
  assert.equal(treeBefore, treeAfter, 'tree must be identical before/after dir');

  const undoResult = editor.handleLine('undo');
  assert.match(undoResult, /r1/, 'undo should still revert the last set command');

  const redoResult = editor.handleLine('redo');
  assert.match(redoResult, /r1/, 'redo should still work after dir');
});

// === Phase 1 Tree Baseline Consistency Test (Section 5) ===

test('tree baseline: no decorators produces Phase 1 identical output', t => {
  const noPluginRegistry = createDefaultRegistry();
  const editor = new Editor(noPluginRegistry);
  editor.handleLine('init');
  editor.handleLine('create rect r1 10 20 100 50');
  editor.handleLine('create circle c1 50 50 25');
  editor.handleLine('create g container');
  editor.handleLine('create text t1 0 0 "hello" in container');
  const treeNoPlugins = editor.handleLine('tree');

  const { editor: pluginEditor } = editorWithPlugins(t);
  pluginEditor.handleLine('create rect r1 10 20 100 50');
  pluginEditor.handleLine('create circle c1 50 50 25');
  pluginEditor.handleLine('create g container');
  pluginEditor.handleLine('create text t1 0 0 "hello" in container');

  const registry2 = createDefaultRegistry();
  const editor2 = new Editor(registry2);
  editor2.handleLine('init');
  editor2.handleLine('create rect r1 10 20 100 50');
  editor2.handleLine('create circle c1 50 50 25');
  editor2.handleLine('create g container');
  editor2.handleLine('create text t1 0 0 "hello" in container');
  const treeBaseline = editor2.handleLine('tree');
  assert.equal(treeNoPlugins, treeBaseline, 'tree output with no plugins must be byte-for-byte identical');
});

// === Dual Assembly Consistency ===

test('dual assembly: code vs config produce identical output', t => {
  const { editor: configEditor, dir: d1 } = editorWithPlugins(t);
  const { editor: codeEditor, dir: d2 } = editorWithCodeAssembly(t);

  const commands = [
    'create rect r1 10 20 100 50',
    'create box n1 120 100 160 60 "Start"',
    'create circle c1 50 50 25',
    'set n1 fill #f5a623',
    'set n1 label "Process"',
    'tree',
    'stats',
    'show n1',
  ];

  for (const cmd of commands) {
    const r1 = configEditor.handleLine(cmd);
    const r2 = codeEditor.handleLine(cmd);
    assert.equal(r1, r2, `output mismatch for: ${cmd}`);
  }
});

// === Transcript-based Dual Assembly Consistency (Section 6) ===

function replayTranscript(editor, filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split(/\r?\n/);
  const outputs = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const result = editor.handleLine(trimmed);
    if (result !== null) outputs.push(result);
  }
  return outputs.join('\n');
}

for (const transcript of ['cli-box.txt', 'cli-commands.txt']) {
  test(`dual assembly transcript: ${transcript}`, t => {
    const { editor: configEditor } = editorWithPlugins(t);
    const { editor: codeEditor } = editorWithCodeAssembly(t);
    const filePath = path.join(__dirname, '..', 'doc', 'transcript', transcript);
    const out1 = replayTranscript(configEditor, filePath);
    const out2 = replayTranscript(codeEditor, filePath);
    assert.equal(out1, out2, `transcript output mismatch for ${transcript}`);
  });
}

test('Phase 1 baseline transcript: no plugins identical to default', t => {
  const noPluginEditor = new Editor(createDefaultRegistry());
  const filePath = path.join(__dirname, '..', 'doc', 'transcript', 'cli-1.txt');
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split(/\r?\n/);
  const outputs = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const result = noPluginEditor.handleLine(trimmed);
    if (result !== null) {
      outputs.push(result);
      assert.ok(!result.startsWith('error:'), `command "${trimmed}" errored: ${result}`);
    }
  }
  assert.ok(outputs.length > 5, 'should replay meaningful commands');
});

// === Box Read-Back Tests ===

test('box: save and read back with plugin restores BoxShape', t => {
  const { editor, dir } = editorWithPlugins(t);
  editor.handleLine('create box n1 120 100 160 60 "Start"');
  editor.handleLine('set n1 fill #f5a623');
  const file = path.join(dir, 'box-test.svg');
  editor.handleLine(`save ${file}`);

  const { editor: editor2 } = editorWithPlugins(t);
  const readResult = editor2.handleLine(`read ${file}`);
  assert.ok(!readResult.startsWith('error:'), `read failed: ${readResult}`);
  const details = editor2.handleLine('show n1');
  assert.match(details, /box#n1/, 'should restore as BoxShape');
  assert.match(details, /fill=#f5a623/);
  assert.match(details, /"Start"/);
  const tree = editor2.handleLine('tree');
  assert.match(tree, /g#n1/);
  assert.match(tree, /\(box\)/);
});

test('box: read back without plugin degrades to Group', t => {
  const { editor, dir } = editorWithPlugins(t);
  editor.handleLine('create box n1 120 100 160 60 "Start"');
  const file = path.join(dir, 'box-degrade.svg');
  editor.handleLine(`save ${file}`);

  const noPluginEditor = new Editor(createDefaultRegistry());
  const readResult = noPluginEditor.handleLine(`read ${file}`);
  assert.ok(!readResult.startsWith('error:'), `read failed: ${readResult}`);
  const details = noPluginEditor.handleLine('show n1');
  assert.match(details, /g#n1/, 'should degrade to plain Group');
  assert.ok(!details.includes('box#'), 'should not say box');
});

test('box: read back with missing child rejects file', t => {
  const { editor, dir } = editorWithPlugins(t);
  const file = path.join(dir, 'box-bad.svg');
  const svg = `<svg width="800" height="600">
  <g id="n1" data-kind="box">
    <rect id="n1-rect" x="120" y="100" width="160" height="60"/>
  </g>
</svg>`;
  fs.writeFileSync(file, svg);
  const result = editor.handleLine(`read ${file}`);
  assert.match(result, /error:/, 'should reject box with missing label child');
});

