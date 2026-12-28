import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { mount } from './app.js';
import { createTaskTwin } from './twin.js';

test('role change, denied write, successful write and reset', async () => {
  const { window } = new JSDOM(await readFile(new URL('index.html', import.meta.url), 'utf8'));
  const find = selector => window.document.querySelector(selector);
  mount(find('#app'), createTaskTwin());

  const tasks = () => [...window.document.querySelectorAll('#tasks li')]
    .map(item => [item.textContent.trim(), item.querySelector('input').checked]);
  const add = text => {
    find('#title').value = text;
    find('#add').dispatchEvent(new window.Event('submit', { cancelable: true }));
  };
  const start = tasks();
  assert.equal(start.length, 2);

  // A viewer cannot write, and the list stays as it was.
  add('Not allowed');
  assert.match(find('#status').textContent, /403/);
  assert.deepEqual(tasks(), start);
  find('#tasks input').click();
  assert.match(find('#status').textContent, /403/);
  assert.deepEqual(tasks(), start);

  find('#role').value = 'editor';
  find('#role').dispatchEvent(new window.Event('change'));
  add('Feed the pretend fish');
  assert.deepEqual(tasks().at(-1), ['Feed the pretend fish', false]);
  find('#tasks input').click();
  assert.equal(tasks()[0][1], true);

  find('#reset').click();
  assert.deepEqual(tasks(), start);
  assert.equal(find('#role').value, 'viewer');
});
