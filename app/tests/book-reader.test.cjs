'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async () => {
  const assets = path.resolve(__dirname, '../assets');
  assert.equal(fs.existsSync(path.join(assets, 'book-data.js')), false);
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 900}});
    const errors = [];
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => requests.push(request.url()));
    await page.goto(pathToFileURL(path.join(assets, 'index.html')).href);
    await page.evaluate(() => {
      state.books.pancreas = {page: 7, paragraph: 0, offset: -100, fontSize: 24};
      const id = 'bookctx-pancreas-1-0-0';
      state.saved[id] = true;
      state.bookContextCards[id] = {word: '手紙', reading: 'てがみ', sentence: '手紙を書いた。', title: '旧版读物'};
      save();
    });
    await page.reload();
    assert.equal(await page.evaluate(() => state.books.pancreas.page), 7);
    assert.equal(await page.evaluate(() => bookContextCard('bookctx-pancreas-1-0-0').sentence), '手紙を書いた。');
    await page.evaluate(() => openBookSource(bookContextCard('bookctx-pancreas-1-0-0')));
    await page.getByText('此旧版内置读物已下架。仍可复习备份中保存的原句。').waitFor();

    await page.evaluate(() => openBook());
    const word = page.getByRole('button', {name: '最新版', exact: true}).first();
    await word.click();
    assert.match(await page.locator('.book-peek-meaning').innerText(), /同名资料/);
    await page.keyboard.press('Escape');
    await page.locator('[data-action=book-next]').click();
    await page.reload();
    await page.evaluate(() => openBook());
    await page.getByRole('heading', {name: '認識を合わせる', exact: true}).waitFor();
    assert.equal(await page.evaluate(() => bookPage), 1);
    assert.equal(requests.some(url => url.endsWith('/book-data.js')), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
