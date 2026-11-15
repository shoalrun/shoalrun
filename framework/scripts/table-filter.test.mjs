import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesTableRow, sortTableRows } from '../assets/table-filter.js';

test('table filter matches all search words without case sensitivity', () => {
  assert.equal(matchesTableRow('Alpha first option', ''), true);
  assert.equal(matchesTableRow('Alpha first option', 'FIRST alpha'), true);
  assert.equal(matchesTableRow('Alpha first option', 'alpha missing'), false);
});

test('table sorting handles signed decimals, blanks, and stable ties in both directions', () => {
  const rows = ['10', '-2', '', '2.5', '+2.5', '0'].map(value => ({ cells: [{ textContent: value }] }));
  assert.deepEqual(sortTableRows(rows, 0), [rows[1], rows[5], rows[3], rows[4], rows[0], rows[2]]);
  assert.deepEqual(sortTableRows(rows, 0, true), [rows[0], rows[3], rows[4], rows[5], rows[1], rows[2]]);
  assert.equal(rows[0].cells[0].textContent, '10', 'source order is unchanged');
});

test('table sorting uses natural text order for mixed columns', () => {
  const rows = ['Item 10', 'item 2', 'Item 2', '3', ''].map(value => ({ cells: [{ textContent: value }] }));
  assert.deepEqual(sortTableRows(rows, 0, false, 'en'), [rows[3], rows[1], rows[2], rows[0], rows[4]]);
  assert.deepEqual(sortTableRows(rows, 0, true, 'en'), [rows[0], rows[1], rows[2], rows[3], rows[4]]);
});
