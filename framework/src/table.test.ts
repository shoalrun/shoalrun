import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { compile } from './compiler.js';
import puppeteer from 'puppeteer';
import { createSiteServer } from './server.js';

test('optional table controls preserve the full Markdown table', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'shoalrun-table-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config = path.join(directory, 'docs.config.yaml');
  const page = path.join(directory, 'content', 'start.mdx');
  const output = path.join(directory, 'dist');
  await mkdir(path.dirname(page));
  await writeFile(config, `schemaVersion: 1
site: { title: Test docs }
theme: { preset: ledger, palette: amethyst, mode: system, toggle: true }
publications:
  defaults: { channel: production, version: current, language: en }
  channels: { production: { pathPrefix: "" } }
  versions: { current: { pathPrefix: "" } }
  enabled: [{ channel: production, version: current }]
navigation: [{ id: start, doc: guide.start }]
`);
  const frontmatter = `---
id: guide.start
title: Start
type: guide
summary: Start here.
slug: /
channel: production
version: current
access: { policy: public }
---
`;
  await writeFile(page, `${frontmatter}
<Table sort filter sticky widths="30% auto">

| Name | Value |
| --- | --- |
| Alpha | 10 |
| Beta | -2 |
| Gamma | 2.5 |
| Delta | 2.5 |
| Empty | |

</Table>
`);
  await compile(config, output);
  const html = await readFile(path.join(output, 'index.html'), 'utf8');
  const markdown = await readFile(path.join(output, 'index.md'), 'utf8');
  assert.match(html, /class="doc-table" data-table-sort="" data-table-filter/);
  assert.match(html, /class="doc-table-scroll doc-table-sticky" tabindex="0"/);
  assert.match(html, /<input type="search"/);
  assert.match(html, /src="\/assets\/table-filter\.js"/);
  assert.match(html, /<th style="width:30%">Name<\/th>\s*<th>Value<\/th>/);
  assert.match(html, /<td>Alpha<\/td>/);
  assert.match(markdown, /\| Alpha\s+\| 10\s+\|/);
  assert.match(markdown, /\| Beta\s+\| -2\s+\|/);
  assert.doesNotMatch(markdown, /<Table|30%|Filter rows|Showing \d/);

  const server = await createSiteServer(output);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>(resolve => { server.closeAllConnections(); server.close(() => resolve()); }));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const browser = await puppeteer.launch();
  t.after(() => browser.close());
  const browserPage = await browser.newPage();
  const errors: string[] = [];
  browserPage.on('pageerror', error => errors.push(String(error)));
  await browserPage.goto(origin, { waitUntil: 'networkidle0' });
  const firstColumnShare = () => browserPage.$eval('.doc-table table', table =>
    table.rows[0].cells[0].getBoundingClientRect().width / table.getBoundingClientRect().width);
  assert.ok(Math.abs(await firstColumnShare() - 0.3) < 0.01);
  const order = () => browserPage.$$eval('.doc-table tbody tr', rows => rows.map(row => row.cells[0].textContent));
  const valueButton = '.doc-table th:nth-child(2) button';
  await browserPage.focus(valueButton);
  await browserPage.keyboard.press('Enter');
  assert.deepEqual(await order(), ['Beta', 'Gamma', 'Delta', 'Alpha', 'Empty']);
  assert.equal(await browserPage.$eval('.doc-table th:nth-child(2)', node => node.getAttribute('aria-sort')), 'ascending');
  assert.ok(await browserPage.$eval(valueButton, node => node === document.activeElement), 'sort keeps keyboard focus');
  await browserPage.keyboard.press('Space');
  assert.deepEqual(await order(), ['Alpha', 'Gamma', 'Delta', 'Beta', 'Empty']);
  await browserPage.type('.doc-table-filter input', 'Gamma');
  await browserPage.click(valueButton);
  assert.deepEqual(await browserPage.$$eval('.doc-table tbody tr', rows => rows.filter(row => !row.hidden).map(row => row.cells[0].textContent)), ['Gamma']);
  assert.equal(await browserPage.$eval('.doc-table-count', node => node.textContent), 'Showing 1 of 5 rows');
  await browserPage.focus('.doc-table-filter input');
  await browserPage.keyboard.press('Escape');
  assert.deepEqual(await order(), ['Beta', 'Gamma', 'Delta', 'Alpha', 'Empty']);
  await browserPage.click('.doc-table th:first-child button');
  assert.deepEqual(await order(), ['Alpha', 'Beta', 'Delta', 'Empty', 'Gamma']);
  assert.equal(await browserPage.$eval('.doc-table th:nth-child(2)', node => node.hasAttribute('aria-sort')), false);
  for (const mode of ['light', 'dark']) {
    await browserPage.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: mode }]);
    const sizes = await browserPage.$$eval('.doc-table-sort svg', icons => icons.map(icon => {
      const box = icon.getBoundingClientRect();
      return [box.width, box.height];
    }));
    assert.deepEqual(sizes, [[16, 16], [16, 16]], `Ledger ${mode} keeps active and inactive icons equally sized`);
    assert.equal(await browserPage.$eval('.doc-table th:first-child .doc-table-sort-down', node => getComputedStyle(node).visibility), 'hidden');
    assert.equal(await browserPage.$eval('.doc-table th:nth-child(2) .doc-table-sort-down', node => getComputedStyle(node).visibility), 'visible');
    if (process.env.SHOALRUN_TABLE_SCREENSHOT) await browserPage.screenshot({ path: process.env.SHOALRUN_TABLE_SCREENSHOT.replace(/\.png$/, `-ledger-${mode}.png`) as `${string}.png`, fullPage: true });
  }
  await browserPage.setViewport({ width: 390, height: 844 });
  assert.ok(await browserPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (process.env.SHOALRUN_TABLE_SCREENSHOT) await browserPage.screenshot({ path: process.env.SHOALRUN_TABLE_SCREENSHOT as `${string}.png`, fullPage: true });
  assert.deepEqual(errors, []);
  await browserPage.setJavaScriptEnabled(false);
  await browserPage.reload({ waitUntil: 'networkidle0' });
  assert.equal(await browserPage.$('.doc-table-sort'), null);
  assert.ok(Math.abs(await firstColumnShare() - 0.3) < 0.01);
  assert.deepEqual(await order(), ['Alpha', 'Beta', 'Gamma', 'Delta', 'Empty']);

  await writeFile(page, `${frontmatter}
<Table sort>

| Name | Value |
| --- | --- |
| Beta | 10 |
| Alpha | 2 |

</Table>
`);
  await compile(config, output);
  const sortOnly = await readFile(path.join(output, 'index.html'), 'utf8');
  assert.match(sortOnly, /data-table-sort/);
  assert.doesNotMatch(sortOnly, /<table style=/);
  assert.doesNotMatch(sortOnly, /data-table-filter/);
  assert.match(sortOnly, /src="\/assets\/table-filter\.js"/);
  await browserPage.setJavaScriptEnabled(true);
  await browserPage.reload({ waitUntil: 'networkidle0' });
  await browserPage.click(valueButton);
  assert.deepEqual(await order(), ['Alpha', 'Beta']);

  const withWidths = (widths: string) => writeFile(page, `${frontmatter}
<Table widths="${widths}">

| Key | Description | Count |
| --- | --- | ---: |
| A | First | 1 |

</Table>
`);
  await withWidths('8rem, auto, 60px');
  await compile(config, output);
  const sized = await readFile(path.join(output, 'index.html'), 'utf8');
  assert.match(sized, /<th style="width:8rem">Key<\/th>\s*<th>Description<\/th>\s*<th align="right" style="width:60px">Count/);
  await withWidths('auto 20%');
  await assert.rejects(compile(config, output), /expected 3, got 2/);
  for (const invalid of ['0px', '-1rem', '101%', '10px;color:red']) {
    await withWidths(`auto ${invalid} auto`);
    await assert.rejects(compile(config, output), /widths column 2/);
  }

  await writeFile(page, `${frontmatter}
<Table sort="true">

| Name | Value |
| --- | --- |
| Alpha | One |

</Table>
`);
  await assert.rejects(compile(config, output), /<Table> only accepts bare filter, sticky, and sort attributes/);
});
