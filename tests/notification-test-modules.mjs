
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { create } from 'zustand';

function load(path, modules) {
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  runInNewContext(code, {
    exports,
    require: (name) => {
      if (!(name in modules)) throw new Error('Unexpected notification dependency: ' + name);
      return modules[name];
    },
    setTimeout: (fn, duration) => {
      const timer = setTimeout(fn, duration);
      timer.unref();
      return timer;
    },
    clearTimeout,
  });
  return exports;
}

export const notificationModule = load('../src/app/notifications.ts', { zustand: { create } });
export const deadlineModule = load('../src/utils/jobDeadline.ts', { '../app/notifications': notificationModule });
