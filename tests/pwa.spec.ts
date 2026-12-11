import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { serializeBackup } from '../src/backup';
import { appUrl, day, fixture, manage, openList, today } from './touch';

// PWA版（dist/）を playwright.config.ts の webServer で配信して確認する。
const pwaUrl = 'http://127.0.0.1:4173/';
test.use({ offline: false });

async function controlled(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

test('manifest・アイコン・Service Worker を読み込み、インストール可能な構成になっている', async ({ page, request }) => {
  await page.goto(pwaUrl);
  await expect(page.getByRole('region', { name: '月間カレンダー' })).toBeVisible();
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(new URL(href!, pwaUrl).href)).json();
  expect(manifest).toMatchObject({ id: './', name: 'スケジュール', short_name: 'スケジュール', display: 'standalone', theme_color: '#121212', background_color: '#121212', start_url: './' });
  expect(manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`)).toEqual(['192x192:any', '512x512:any', '512x512:maskable']);
  for (const icon of manifest.icons) {
    const response = await request.get(new URL(icon.src, pwaUrl).href);
    expect(response.headers()['content-type']).toBe('image/png');
    const png = await response.body(), size = Number(icon.sizes.split('x')[0]);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
  }
  await controlled(page);
  // CSP は外部通信の禁止を維持し、manifest と Service Worker だけを許可する。
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("connect-src 'none'"); expect(csp).toContain("manifest-src 'self'"); expect(csp).toContain("worker-src 'self'");
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys(); const cache = await caches.open(keys[0]);
    return { keys, files: (await cache.keys()).map(r => new URL(r.url).pathname).sort() };
  });
  expect(cached.keys).toHaveLength(1); expect(cached.keys[0]).toMatch(/^hibi-yotei-[0-9a-f]{12}$/);
  expect(cached.files).toEqual(['/', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/index.html', '/manifest.webmanifest']);
});

test('オフラインで再読み込みしても起動し、保存・表示・既存バックアップのインポートができる', async ({ page, context }) => {
  // 実際の日付に左右されないよう、テストの日付（today）の月を表示させる。
  await page.clock.install({ time: new Date('2026-11-06T10:00:00+09:00') });
  await page.goto(pwaUrl); await controlled(page);
  await context.setOffline(true);
  await page.reload(); await expect(page.getByRole('region', { name: '月間カレンダー' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // 既存形式のバックアップ（featureMemo なし）をインポートする。
  await manage(page);
  await page.getByLabel('バックアップJSON').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(serializeBackup(fixture())) });
  await page.getByRole('button', { name: '置き換えて復元' }).click();
  await expect(page.getByRole('region', { name: '月間カレンダー' })).toBeVisible();
  await day(page, today);
  await expect(page.getByLabel('日付タイトル')).toHaveValue('通常日');
  await expect(page.locator('.entry-time')).toHaveText(['23:00', '翌01:30']);
  await page.getByLabel('日付タイトル').fill('オフラインで変更'); await page.getByLabel('メモ').fill('オフラインのメモ');
  await page.getByRole('button', { name: 'カレンダーに戻る' }).click();
  await page.reload(); await day(page, today);
  await expect(page.getByLabel('日付タイトル')).toHaveValue('オフラインで変更');
  await expect(page.getByLabel('メモ')).toHaveValue('オフラインのメモ');
  await expect(page.locator('.elapsed-row')).toHaveText('深夜作業（2時間30分）');
});

test('新しい版の Service Worker は古い版のキャッシュを削除し、ほかのアプリのキャッシュは残す', async ({ page }) => {
  await page.goto(pwaUrl); await controlled(page);
  const current = await page.evaluate(() => caches.keys());
  await page.evaluate(async () => {
    await (await caches.open('hibi-yotei-000000000000')).put('/old', new Response('old'));
    await (await caches.open('other-app')).put('/other', new Response('other'));
    for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
  });
  await page.reload(); await controlled(page);
  expect((await page.evaluate(() => caches.keys())).sort()).toEqual([...current, 'other-app'].sort());
});

test('単一HTML版はファイルを直接開いて動き、manifest も Service Worker も使わない', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-06T10:00:00+09:00') });
  await page.goto(appUrl); await expect(page.getByRole('region', { name: '月間カレンダー' })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  // file:// では Service Worker を登録できない。制御されていないことを確認する。
  expect(await page.evaluate(() => navigator.serviceWorker?.controller ?? null)).toBeNull();
  // 「最新版に更新」ボタンと版は表示しない。
  await page.getByRole('button', { name: 'メニュー', exact: true }).click(); await expect(page.getByRole('dialog', { name: 'メニュー' })).toBeVisible();
  await expect(page.getByRole('button', { name: '最新版に更新' })).toHaveCount(0); await expect(page.locator('.modal-footer')).toHaveCount(0); await expect(page.locator('meta[name="app-version"]')).toHaveCount(0);
});
// 版を切り替えられる配信サーバー。dist/ の内容を、版（日時）とキャッシュ名だけ変えて返す。
// mode：ok＝通常、down＝接続を切る、hang＝sw.js の返事を返さない（release で返す）。
async function versionServer() {
  const dist = path.resolve('dist'), types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
  const built = /const VERSION = '([^']+)'/.exec(await readFile(path.join(dist, 'sw.js'), 'utf8'))![1], hash = /PREFIX \+ '([0-9a-f]{12})'/.exec(await readFile(path.join(dist, 'sw.js'), 'utf8'))![1];
  const state = { version: 1, mode: 'ok' as 'ok' | 'down' | 'hang', waiting: [] as (() => void)[] };
  const id = (n: number) => `2026.12.0${n} 02:50:33.123`;
  const send = async (file: string, response: ServerResponse) => {
    let body: Buffer;
    try { body = await readFile(path.join(dist, file)); } catch { response.writeHead(404).end(); return; }
    if (/\.(html|js)$/.test(file)) body = Buffer.from(body.toString('utf8').replaceAll(built, id(state.version)).replaceAll(hash, `00000000000${state.version}`));
    response.writeHead(200, { 'Content-Type': types[path.extname(file)], 'Cache-Control': 'max-age=600' }).end(body);
  };
  const server = createServer((request, response) => {
    const file = path.basename(new URL(request.url!, 'http://x').pathname) || 'index.html';
    if (state.mode === 'down') { request.socket.destroy(); return; }
    if (state.mode === 'hang' && file === 'sw.js') { state.waiting.push(() => void send(file, response)); return; }
    void send(file, response);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  return { state, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, label: (n: number) => `版 ${id(n).slice(0, 16)}`,
    release: () => { state.mode = 'ok'; state.waiting.splice(0).forEach(reply => reply()); },
    close: () => new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections(); }) };
}
const updateButton = (page: Page) => page.locator('.update-button'), updateMessage = (page: Page) => page.locator('.update-message');
const openMenu = (page: Page) => page.getByRole('button', { name: 'メニュー', exact: true }).click();
// 読み込み直されたかを見分ける印。
const mark = (page: Page) => page.evaluate(() => { (window as any).__mark = true; }), marked = (page: Page) => page.evaluate(() => !!(window as any).__mark);
const cacheKeys = (page: Page) => page.evaluate(() => caches.keys());

test.describe('最新版に更新', () => {
  let server: Awaited<ReturnType<typeof versionServer>>;
  test.beforeEach(async ({ page }) => { server = await versionServer(); await page.goto(server.url); await controlled(page); await mark(page); });
  test.afterEach(async () => { await server.close(); });

  test('カードの下に版とボタンを出し、押しても閉じない。新しい版がなければ「最新版です」。どの画面でも出て、320/390/412pxで重ならない', async ({ page }) => {
    const errors: string[] = [], requests: string[] = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('request', r => requests.push(r.url()));
    await openMenu(page); const menu = page.getByRole('dialog', { name: 'メニュー' });
    await expect(page.locator('.update-version')).toHaveText(server.label(1)); await expect(updateButton(page)).toHaveText('最新版に更新');
    await updateButton(page).click(); await expect(updateMessage(page)).toHaveText('最新版です'); await expect(updateButton(page)).toBeEnabled(); await expect(menu).toBeVisible();
    await page.locator('.update-version').click(); await updateMessage(page).click(); await expect(menu).toBeVisible(); expect(await marked(page)).toBe(true);
    for (const width of [320, 390, 412]) {
      await page.setViewportSize({ width, height: 740 });
      for (const text of ['最新版です', '更新を確認できませんでした', '保存できなかったため更新を中止しました']) {
        const layout = await page.evaluate(text => {
          document.querySelector('.update-message')!.textContent = text;
          const box = (s: string) => document.querySelector(s)!.getBoundingClientRect(), card = box('dialog[open]>section'), info = box('.update-info'), version = box('.update-version'), button = box('.update-button');
          return { below: button.top >= card.bottom && info.top >= card.bottom, right: Math.abs(button.right - card.right) < 1, gap: info.right <= button.left && version.right <= info.right, left: info.left >= card.left - 1, row: info.top < button.bottom && info.bottom > button.top, inside: Math.max(button.bottom, info.bottom) <= innerHeight, noScroll: document.documentElement.scrollWidth <= innerWidth && document.querySelector('dialog[open]')!.scrollWidth <= document.querySelector('dialog[open]')!.clientWidth };
        }, text);
        expect(layout).toEqual({ below: true, right: true, gap: true, left: true, row: true, inside: true, noScroll: true });
      }
    }
    await page.setViewportSize({ width: 320, height: 740 });
    await page.mouse.click(5, 5); await expect(menu).toHaveCount(0);
    const inMenu = async () => { await openMenu(page); await expect(updateButton(page)).toBeVisible(); await expect(page.locator('.update-version')).toBeVisible(); await page.getByRole('button', { name: '閉じる', exact: true }).click(); };
    await openList(page); await inMenu(); await page.getByRole('button', { name: 'カレンダーに戻る' }).click();
    await page.locator('.calendar-day.is-today').click(); await inMenu();
    for (const name of ['予定タイトル一覧', 'データ管理', '更新履歴']) { await manage(page, name); await inMenu(); await page.locator('.back-button').click(); }
    expect(errors).toEqual([]); expect(requests.every(url => url.startsWith(server.url) || /^(data|blob):/.test(url))).toBe(true);
  });

  test('新しい版があれば有効になるのを待ち、入力途中の内容を保存してから1回で切り替わる。古い版のキャッシュは消える', async ({ page }) => {
    server.state.version = 2;
    await page.getByRole('textbox', { name: '全体メモ' }).fill('更新直前の入力'); await openMenu(page);
    await updateButton(page).click(); await expect.poll(() => marked(page).catch(() => true)).toBe(false);
    await expect(page.getByRole('textbox', { name: '全体メモ' })).toHaveValue('更新直前の入力');
    await openMenu(page); await expect(page.locator('.update-version')).toHaveText(server.label(2)); expect(await cacheKeys(page)).toEqual(['hibi-yotei-000000000002']);
    await mark(page); await updateButton(page).click(); await expect(updateMessage(page)).toHaveText('最新版です'); expect(await marked(page)).toBe(true);
  });

  test('裏の更新で新しい版が有効になっても画面は勝手に読み込み直さず、ボタンを押すと切り替わる', async ({ page }) => {
    server.state.version = 2;
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update(); });
    await expect.poll(() => cacheKeys(page)).toEqual(['hibi-yotei-000000000002']); await page.waitForTimeout(500);
    expect(await marked(page)).toBe(true); await openMenu(page); await expect(page.locator('.update-version')).toHaveText(server.label(1));
    await updateButton(page).click(); await expect.poll(() => marked(page).catch(() => true)).toBe(false);
    await openMenu(page); await expect(page.locator('.update-version')).toHaveText(server.label(2));
  });

  test('保存に失敗したら読み込み直さず中止を知らせ、もう一度押して保存できれば切り替わる', async ({ page }) => {
    server.state.version = 2;
    await page.evaluate(() => { const original = IDBObjectStore.prototype.put; (window as any).__restorePut = () => { IDBObjectStore.prototype.put = original; }; IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError'); }; });
    await page.getByRole('textbox', { name: '全体メモ' }).fill('消えてはいけない入力'); await openMenu(page);
    await updateButton(page).click(); await expect(updateMessage(page)).toHaveText('保存できなかったため更新を中止しました'); await expect(updateButton(page)).toBeEnabled();
    expect(await marked(page)).toBe(true); await expect(page.locator('.feature-memo-text')).toHaveValue('消えてはいけない入力');
    await page.evaluate(() => (window as any).__restorePut()); await updateButton(page).click(); await expect.poll(() => marked(page).catch(() => true)).toBe(false);
    await expect(page.locator('.feature-memo-text')).toHaveValue('消えてはいけない入力'); await openMenu(page); await expect(page.locator('.update-version')).toHaveText(server.label(2));
  });

  test('つながらないときは「更新を確認できませんでした」。つながれば確認し直せる', async ({ page }) => {
    server.state.mode = 'down'; await openMenu(page); await updateButton(page).click();
    await expect(updateMessage(page)).toHaveText('更新を確認できませんでした'); await expect(updateButton(page)).toBeEnabled(); expect(await marked(page)).toBe(true);
    server.state.mode = 'ok'; await updateButton(page).click(); await expect(updateMessage(page)).toHaveText('最新版です');
  });

  test('確認中はボタンを押せず、15秒で打ち切る。打ち切ったあとやメニューを閉じたあとに新しい版が届いても読み込み直さない', async ({ page }) => {
    await page.clock.install(); await page.reload(); await mark(page); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(500);
    server.state.version = 2; server.state.mode = 'hang';
    await openMenu(page); await updateButton(page).click(); await expect(updateButton(page)).toHaveText('確認中…'); await expect(updateButton(page)).toBeDisabled();
    await expect.poll(() => server.state.waiting.length).toBeGreaterThan(0);
    await page.clock.runFor(13_000); await expect(updateButton(page)).toBeDisabled(); await page.clock.runFor(3_000);
    await expect(updateMessage(page)).toHaveText('更新を確認できませんでした'); await expect(updateButton(page)).toBeEnabled();
    await updateButton(page).click(); await expect(updateButton(page)).toBeDisabled(); await page.getByRole('button', { name: '閉じる', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0);
    server.release(); await expect.poll(() => cacheKeys(page)).toEqual(['hibi-yotei-000000000002']); await page.waitForTimeout(500); expect(await marked(page)).toBe(true);
    await openMenu(page); await updateButton(page).click(); await expect.poll(() => marked(page).catch(() => true)).toBe(false);
  });
});
