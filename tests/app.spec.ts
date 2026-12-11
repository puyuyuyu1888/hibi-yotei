import { test,expect,type Page } from '@playwright/test';
import { CHANGELOG } from '../src/changelog';
import { add,day,drag,exported,fixture,manage,open,openList,stored,swipe,today } from './touch';
test.beforeEach(async({page})=>open(page));
test('2行の時刻入力と自由入力＋選択、自動整列、交互の経過時間行、320/390px表示',async({page})=>{
  await day(page);await add(page,'10:00','作業開始');await add(page,'08:00','起床');
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await page.getByLabel('時刻',{exact:true}).fill('08:30');await page.getByLabel('自由入力タイトル').fill('朝の');
  const select=page.getByRole('combobox',{name:'タイトル選択'});await select.selectOption('title-1');await select.selectOption('');await expect(page.getByLabel('自由入力タイトル')).toHaveValue('朝の');await select.selectOption('title-1');expect(await select.getAttribute('multiple')).toBeNull();
  for(const width of [320,390]){await page.setViewportSize({width,height:740});const boxes=await page.locator('.editor-control-row').evaluate(el=>Array.from(el.children).map(c=>{const b=c.getBoundingClientRect();return b.y+b.height/2;}));expect(Math.max(...boxes)-Math.min(...boxes)).toBeLessThan(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.setViewportSize({width:320,height:740});await page.screenshot({path:'test-results/input-320.png',fullPage:true});
  await page.getByRole('button',{name:'決定'}).click();await expect(page.locator('.entry-time')).toHaveText(['08:00','08:30','10:00']);await expect(page.locator('.time-row .entry-title')).toHaveText(['起床','朝の準備','作業開始']);await expect(page.locator('.elapsed-content')).toHaveText(['（30分）','（1時間30分）']);await expect(page.locator('.time-row .entry-duration,.timeline .drag-handle,.continuity')).toHaveCount(0);
  for(const width of [320,390]){await page.setViewportSize({width,height:740});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const columns=await page.locator('.time-row .entry-title').evaluateAll(elements=>elements.map(el=>el.getBoundingClientRect().x));expect(new Set(columns).size).toBe(1);}
  await page.setViewportSize({width:320,height:740});await page.screenshot({path:'test-results/schedule-320.png',fullPage:true});
});
test('重複・未入力を拒否し、編集と翌日指定で再整列する',async({page})=>{
  await day(page);await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await page.getByLabel('時刻',{exact:true}).fill('09:00');await page.getByRole('button',{name:'決定'}).click();await expect(page.getByRole('alert')).toContainText('タイトル');await page.getByLabel('自由入力タイトル').fill('外出');await page.getByRole('button',{name:'決定'}).click();
  await add(page,'09:00','重複','',false,false);await expect(page.getByRole('alert')).toContainText('同じ時刻');await page.getByRole('checkbox',{name:'翌日'}).check();await page.getByRole('button',{name:'決定'}).click();await expect(page.locator('.entry-time')).toHaveText(['09:00','翌09:00']);await expect(page.locator('.elapsed-content')).toHaveText('（24時間）');
  await add(page,'08:00','','title-0');await page.locator('.time-row .entry-time').first().click();await page.getByLabel('時刻',{exact:true}).fill('10:00');await page.getByRole('button',{name:'決定'}).click();await expect(page.locator('.entry-time')).toHaveText(['09:00','10:00','翌09:00']);
  await page.locator('.time-row .entry-time').nth(1).click();await page.getByLabel('時刻',{exact:true}).fill('09:00');await page.getByRole('button',{name:'決定'}).click();await expect(page.getByRole('alert')).toContainText('同じ時刻');await page.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(page.locator('.entry-time')).toHaveText(['09:00','10:00','翌09:00']);
});
test('区間タイトルの自動保存、分割・削除確認・統合とIDに沿った保持',async({page})=>{
  await day(page);await add(page,'08:00','起床');await add(page,'09:00','出発');await page.locator('.elapsed-content').click();await page.getByLabel('経過時間タイトル').fill('準備');await page.locator('h1').click();await expect(page.locator('.elapsed-content')).toHaveText('準備（1時間）');
  await add(page,'08:30','着替え');await expect(page.locator('.elapsed-content')).toHaveText(['準備（30分）','（30分）']);await page.locator('.elapsed-content').nth(1).click();await page.getByLabel('経過時間タイトル').fill('後半');await page.locator('h1').click();
  await page.locator('.time-row .entry-time').nth(1).click();await page.getByRole('button',{name:'削除',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('経過時間タイトル「後半」も削除');await page.getByRole('dialog').getByRole('button',{name:'キャンセル'}).click();await expect(page.locator('.time-row')).toHaveCount(3);
  await page.getByRole('button',{name:'削除',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'削除',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('.elapsed-content')).toHaveText('準備（1時間）');
  const id=(await stored(page)).days[today].entries.find(e=>e.time==='08:00')!.id;await page.locator('.time-row .entry-time').first().click();await page.getByLabel('時刻',{exact:true}).fill('10:00');await page.getByRole('button',{name:'決定'}).click();await expect(page.locator('.entry-time')).toHaveText(['09:00','10:00']);expect((await stored(page)).days[today].entries.find(e=>e.id===id)!.elapsedTitle).toBe('準備');
  await page.locator('.time-row .entry-time').last().click();await page.getByLabel('時刻',{exact:true}).fill('08:00');await page.getByRole('button',{name:'決定'}).click();await expect(page.locator('.elapsed-content')).toHaveText('準備（1時間）');
});
test('候補の追加・改名・削除・タッチ並べ替えと参照タイトルを維持する',async({page})=>{
  await day(page);await add(page,'08:00','朝の','title-1');await manage(page,'予定タイトル一覧');await page.getByRole('button',{name:'準備',exact:true}).click();await page.getByLabel('名前',{exact:true}).fill('支度');await page.getByRole('button',{name:'保存',exact:true}).click();await drag(page,1,0);await expect(page.locator('.option-row').first()).toHaveText('支度');
  await page.getByRole('button',{name:'支度を削除'}).click();await page.getByRole('dialog').getByRole('button',{name:'削除',exact:true}).click();await page.getByRole('button',{name:'管理画面を閉じる'}).click();await expect(page.locator('.time-row .entry-title')).toHaveText('朝の支度');
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await page.getByLabel('タイトル選択').selectOption('__add_option__');await page.getByLabel('新しいタイトル選択名').fill('集合');await page.getByRole('button',{name:'追加',exact:true}).click();await expect(page.getByLabel('タイトル選択')).not.toHaveValue('');await page.getByLabel('時刻',{exact:true}).fill('09:00');await page.getByRole('button',{name:'決定'}).click();await expect(page.locator('.time-row .entry-title')).toHaveText(['朝の支度','集合']);
});

test('追加カードは背景・キャンセル・Escで下書きを破棄し、内部操作では閉じない',async({page})=>{
  await day(page);const original=await stored(page);
  await expect(page.getByRole('button',{name:'＋ 時刻入力',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();const card=page.getByRole('dialog',{name:'新規時刻入力'});
  await expect(card).toBeVisible();await expect(card.getByRole('button',{name:'削除',exact:true})).toHaveCount(0);await expect(page.locator('dialog[open]')).toHaveCount(1);await expect(page.locator('.day-detail')).toBeAttached();
  expect(await card.evaluate(el=>getComputedStyle(el,'::backdrop').backgroundColor)).toBe('rgba(0, 0, 0, 0.7)');
  await page.getByLabel('時刻',{exact:true}).fill('08:00');await page.getByLabel('自由入力タイトル').fill('中断する');await page.getByRole('checkbox',{name:'翌日'}).check();
  await card.locator('.modal-header h2').click();await expect(card).toBeVisible();expect(await stored(page)).toEqual(original);
  await page.mouse.click(2,2);await expect(card).toHaveCount(0);expect(await stored(page)).toEqual(original);
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await expect(page.getByLabel('時刻',{exact:true})).toHaveValue('');await expect(page.getByRole('checkbox',{name:'翌日'})).not.toBeChecked();
  await page.getByLabel('自由入力タイトル').fill('キャンセルする');await page.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(card).toHaveCount(0);expect(await stored(page)).toEqual(original);
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await page.getByLabel('タイトル選択').selectOption('__add_option__');await page.getByLabel('新しいタイトル選択名').fill('破棄する候補');await page.getByRole('button',{name:'追加',exact:true}).click();await page.keyboard.press('Escape');await expect(card).toHaveCount(0);expect(await stored(page)).toEqual(original);
});

test('時刻部分だけからIDに対応する修正カードを開き、中断時は元の予定を維持する',async({page})=>{
  await day(page);await add(page,'08:00','朝の','title-1');await add(page,'09:00','予定B','',true);const before=await stored(page);
  await page.locator('.time-row .entry-title').first().click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('.elapsed-content').click();await page.getByLabel('経過時間タイトル').fill('区間の直接編集');await page.getByLabel('経過時間タイトル').press('Enter');await expect(page.getByRole('dialog')).toHaveCount(0);
  const updated=await stored(page);await page.getByRole('button',{name:'翌09:00を修正'}).click();const card=page.getByRole('dialog',{name:'時刻の修正'});await expect(card).toBeVisible();await expect(page.getByLabel('時刻',{exact:true})).toHaveValue('09:00');await expect(page.getByLabel('自由入力タイトル')).toHaveValue('予定B');await expect(page.getByLabel('タイトル選択')).toHaveValue('');await expect(page.getByRole('checkbox',{name:'翌日'})).toBeChecked();
  await page.getByLabel('時刻',{exact:true}).fill('07:00');await page.getByLabel('自由入力タイトル').fill('破棄');await page.getByRole('checkbox',{name:'翌日'}).uncheck();await page.mouse.click(2,2);expect(await stored(page)).toEqual(updated);
  await page.getByRole('button',{name:'08:00を修正'}).click();await expect(page.getByLabel('自由入力タイトル')).toHaveValue('朝の');await expect(page.getByLabel('タイトル選択')).toHaveValue('title-1');await page.getByLabel('時刻',{exact:true}).fill('10:00');await page.getByRole('button',{name:'キャンセル',exact:true}).click();expect((await stored(page)).days[today].entries.map(e=>e.time)).toEqual(before.days[today].entries.map(e=>e.time));
});

test('保存完了前は閉じず、保存失敗時はカード内にエラーを表示して元データを保持する',async({page})=>{
  await day(page);await add(page,'08:00','以前');const before=await stored(page);await page.getByRole('button',{name:'08:00を修正'}).click();
  await page.getByLabel('自由入力タイトル').fill('変更');await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;let fail=true;IDBObjectStore.prototype.put=function(value,key){if(fail&&key==='data'){fail=false;throw new DOMException('Full','QuotaExceededError');}return original.call(this,value,key);};});
  await page.getByRole('button',{name:'決定'}).click();await expect(page.getByRole('dialog',{name:'時刻の修正'})).toBeVisible();await expect(page.getByRole('dialog').getByRole('alert')).toContainText('容量');expect(await stored(page)).toEqual(before);await page.getByRole('button',{name:'キャンセル',exact:true}).click();expect(await stored(page)).toEqual(before);
  await page.getByRole('button',{name:'08:00を修正'}).click();await expect(page.getByLabel('自由入力タイトル')).toHaveValue('以前');await page.getByLabel('自由入力タイトル').fill('保存した変更');await page.getByRole('button',{name:'決定'}).click();await expect(page.getByRole('dialog')).toHaveCount(0);expect((await stored(page)).days[today].entries[0].freeTitle).toBe('保存した変更');
});

test('背景スクロールを抑止し、閉じた後に一覧位置を復元してメモを一覧末尾に置く',async({page})=>{
  await day(page);const data=(await stored(page))??{version:2,titles:[],days:{}};data.days[today]={title:'長い一覧',memo:'末尾のメモ',entries:Array.from({length:24},(_,i)=>({id:`point-${i}`,time:`${String(i).padStart(2,'0')}:00`,nextDay:false,freeTitle:`予定${i}`,titleId:null,elapsedTitle:''}))};await stored(page,data);await page.reload();await day(page);
  const order=await page.locator('.day-detail').evaluate(el=>Array.from(el.children).map(child=>child.className));expect(order).toEqual(['day-meta','schedule-area','day-memo']);
  await page.getByRole('button',{name:'12:00を修正'}).scrollIntoViewIfNeeded();const y=await page.evaluate(()=>scrollY);expect(y).toBeGreaterThan(200);await page.getByRole('button',{name:'12:00を修正'}).click();const top=await page.locator('body').evaluate(el=>({position:el.style.position,top:el.style.top}));expect(top.position).toBe('fixed');expect(top.top).toBe(`-${y}px`);
  await page.mouse.move(2,2);await page.mouse.wheel(0,500);expect(await page.locator('body').evaluate(el=>el.style.top)).toBe(top.top);await page.keyboard.press('Escape');expect(await page.evaluate(()=>scrollY)).toBe(y);expect(await page.locator('body').evaluate(el=>el.style.position)).toBe('');
  await page.getByRole('button',{name:'12:00を修正'}).click();await page.getByRole('button',{name:'キャンセル',exact:true}).click();expect(await page.evaluate(()=>scrollY)).toBe(y);
});

test('小さな可視領域でもカード内をスクロールして決定・キャンセルを操作できる',async({page})=>{
  await day(page);await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await page.getByLabel('時刻',{exact:true}).fill('08:00');await page.getByLabel('自由入力タイトル').fill('キーボード表示相当');await page.getByLabel('自由入力タイトル').focus();
  await page.setViewportSize({width:320,height:280});await page.getByLabel('タイトル選択').selectOption('__add_option__');await page.getByLabel('新しいタイトル選択名').fill('新候補');await page.getByRole('button',{name:'追加',exact:true}).scrollIntoViewIfNeeded();await page.getByRole('button',{name:'追加',exact:true}).click();
  const card=page.getByRole('dialog',{name:'新規時刻入力'}),box=await card.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(320);expect(box!.y).toBeGreaterThanOrEqual(0);expect(box!.y+box!.height).toBeLessThanOrEqual(280);expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.getByRole('button',{name:'決定'}).scrollIntoViewIfNeeded();await page.getByRole('button',{name:'決定'}).click();await expect(card).toHaveCount(0);await expect(page.locator('.time-row .entry-title')).toHaveText('キーボード表示相当新候補');
  await page.getByRole('button',{name:'08:00を修正'}).click();await page.getByRole('button',{name:'キャンセル',exact:true}).scrollIntoViewIfNeeded();await page.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('AI確認用コピーは日別画面のメニューだけに表示し、既存の画面配置を変えない',async({page})=>{
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await expect(page.getByRole('button',{name:'AI確認用コピー',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'予定タイトル一覧',exact:true})).toBeVisible();await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await openList(page);await page.getByRole('button',{name:'メニュー',exact:true}).click();await expect(page.getByRole('button',{name:'AI確認用コピー',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await page.getByRole('button',{name:/11月6日/}).click();await expect(page.locator('.day-meta button')).toHaveCount(1);await expect(page.locator('.day-meta button')).toHaveAccessibleName('時刻を追加');await page.getByRole('button',{name:'メニュー',exact:true}).click();await expect(page.getByRole('button',{name:'AI確認用コピー',exact:true})).toBeVisible();await page.getByRole('button',{name:'予定タイトル一覧',exact:true}).click();
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await expect(page.getByRole('button',{name:'AI確認用コピー',exact:true})).toHaveCount(0);
});

test('AIコピーは表示順・結合タイトル・空の区間・実翌日を出力し、秘密欄や保存データを変更しない',async({page,context})=>{
  const external:string[]=[];context.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
  await day(page);await add(page,'23:00','夜の','title-2');await add(page,'01:30','到着','',true);await add(page,'08:00','朝の','title-1');await page.locator('.elapsed-content').last().click();await page.getByLabel('経過時間タイトル').fill('深夜移動');await page.getByLabel('経過時間タイトル').press('Enter');
  await page.getByLabel('日付タイトル').fill('コピー禁止の日付タイトル');await page.getByLabel('メモ').fill('コピー禁止のメモ内容');await page.getByRole('button',{name:'メニュー',exact:true}).click();const before=await stored(page);
  await page.evaluate(()=>{
    const state=window as any;state.copyWrites=0;const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(value,key){state.copyWrites++;return original.call(this,value,key);};
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(text:string)=>{state.copiedText=text;return new Promise<void>(resolve=>{state.finishCopy=resolve;});}}});
  });
  await page.getByRole('button',{name:'AI確認用コピー',exact:true}).click();await expect(page.getByRole('button',{name:'AI確認用コピー',exact:true})).toBeDisabled();await expect(page.getByText('コピーしました',{exact:true})).toHaveCount(0);await page.evaluate(()=>(window as any).finishCopy());await expect(page.getByRole('status')).toHaveText('コピーしました');
  const text=await page.evaluate(()=>(window as any).copiedText as string);
  expect(text.split('\n\n---\n\n')[0]).toBe('2026年11月6日（金）\n\n08:00　朝の準備\n（15時間）\n23:00　夜の作業\n深夜移動（2時間30分）\n翌01:30［11月7日（土）］　到着');
  expect(text).toContain('\n\n---\n\n【AIへの最終確認依頼】');expect(text).toContain('公式時刻表');expect(text).toContain('予定日に実際に運行される列車・バスか。');expect(text).toContain('【未確認・情報不足の項目】');expect(text).not.toMatch(/コピー禁止|title-\d/);for(const entry of before.days[today].entries)expect(text).not.toContain(entry.id);
  expect(await stored(page)).toEqual(before);expect(await page.evaluate(()=>(window as any).copyWrites)).toBe(0);expect(external).toEqual([]);await page.clock.runFor(3001);await expect(page.getByText('コピーしました',{exact:true})).toHaveCount(0);
});

test('Clipboard API拒否時はメニュー内の互換コピーを試し、成功を通知する',async({page})=>{
  await day(page);await add(page,'09:00','出発');const before=await stored(page);
  await page.evaluate(()=>{const state=window as any;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied');}}});document.execCommand=(command:string)=>{const field=document.activeElement as HTMLTextAreaElement;state.legacyCommand=command;state.legacyText=field.value;state.legacyInside=!!field.closest('dialog[open]');return true;};});
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await page.getByRole('button',{name:'AI確認用コピー',exact:true}).click();await expect(page.getByRole('status')).toHaveText('コピーしました');expect(await page.evaluate(()=>(window as any).legacyCommand)).toBe('copy');expect(await page.evaluate(()=>(window as any).legacyInside)).toBe(true);expect(await page.evaluate(()=>(window as any).legacyText)).toContain('09:00　出発');await expect(page.getByLabel('AI確認用テキスト')).toHaveCount(0);expect(await stored(page)).toEqual(before);
});

test('自動コピー不可なら全文を選択できる手動画面を表示し、成功と誤通知しない',async({page})=>{
  await day(page);await add(page,'08:00','予定');const before=await stored(page);await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});document.execCommand=()=>false;});
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await page.getByRole('button',{name:'AI確認用コピー',exact:true}).click();const card=page.getByRole('dialog',{name:'AI確認用コピー',exact:true}),field=page.getByLabel('AI確認用テキスト');await expect(card).toBeVisible();await expect(card).toContainText('自動コピーできませんでした。');await expect(page.getByText('コピーしました',{exact:true})).toHaveCount(0);await expect(page.locator('dialog[open]')).toHaveCount(1);
  const text=await field.inputValue();expect(text).toContain('2026年11月6日（金）\n\n08:00　予定');expect(text).toContain('【AIへの最終確認依頼】');await expect(field).toHaveAttribute('readonly','');await page.getByRole('button',{name:'すべて選択',exact:true}).click();expect(await field.evaluate(el=>(el as HTMLTextAreaElement).selectionEnd-(el as HTMLTextAreaElement).selectionStart)).toBe(text.length);expect(await stored(page)).toEqual(before);
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await page.screenshot({path:'test-results/manual-copy-320.png'});await page.keyboard.press('Escape');await expect(card).toHaveCount(0);await expect(page.locator('.day-detail')).toBeVisible();
});

test('空予定では既存クリップボードを変更せず、依頼文だけのコピーもしない',async({page})=>{
  await day(page);await page.getByLabel('日付タイトル').fill('タイトルだけ');await page.getByLabel('メモ').fill('メモだけ');await page.getByRole('button',{name:'メニュー',exact:true}).click();const before=await stored(page);
  await page.evaluate(()=>{const state=window as any;state.clipboardValue='既存クリップボード';state.copyCalls=0;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>{state.copyCalls++;state.clipboardValue=text;}}});document.execCommand=()=>{state.copyCalls++;return true;};});
  await page.getByRole('button',{name:'AI確認用コピー',exact:true}).click();await expect(page.getByRole('status')).toHaveText('予定がありません');expect(await page.evaluate(()=>(window as any).copyCalls)).toBe(0);expect(await page.evaluate(()=>(window as any).clipboardValue)).toBe('既存クリップボード');expect(await stored(page)).toEqual(before);await expect(page.getByLabel('AI確認用テキスト')).toHaveCount(0);
});

test('経過時間入力の4辺の緑枠と寸法・長文編集・保存を維持する',async({page},info)=>{
  const data=fixture();data.days[today].entries=[
    {id:'a',time:'09:20',nextDay:false,freeTitle:'出発',titleId:null,elapsedTitle:'車移動'},
    {id:'b',time:'10:20',nextDay:false,freeTitle:'コインパーキング到着',titleId:null,elapsedTitle:''},
  ];
  await stored(page,data);await page.reload();await day(page);
  const field=page.getByLabel('経過時間タイトル'),longTitle='長い経過時間タイトル'.repeat(30);
  for(const width of [320,390]){
    await page.setViewportSize({width,height:740});await page.locator('button.elapsed-content').tap();await expect(field).toBeFocused();
    await expect(field).toHaveCSS('outline-color','rgb(127, 209, 160)');await expect(field).toHaveCSS('outline-width','2px');await expect(field).toHaveCSS('outline-style','solid');await expect(field).toHaveCSS('outline-offset','-2px');
    const geometry=()=>field.evaluate(el=>{
      const parent=el.parentElement!,duration=parent.querySelector('.entry-duration')!;
      const box=(node:Element)=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
      return {input:box(el),parent:box(parent),duration:box(duration)};
    });
    const before=await geometry();expect(before.input.x).toBe(before.parent.x);
    // The previous outline setting must have exactly the same layout geometry.
    await field.evaluate(el=>el.style.outlineOffset='3px');expect(await geometry()).toEqual(before);await field.evaluate(el=>el.style.removeProperty('outline-offset'));
    await page.locator('.elapsed-row').screenshot({path:info.outputPath(`elapsed-focus-${width}.png`)});
    await field.fill(longTitle);expect(await geometry()).toEqual(before);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(await field.locator('..').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await field.press('Enter');await expect(page.locator('button.elapsed-content')).toHaveText(`${longTitle}（1時間）`);
    expect(await page.locator('.elapsed-content .entry-title').evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
  }
  const expected=structuredClone(data);expected.days[today].entries[0].elapsedTitle=longTitle;expect(await stored(page)).toEqual(expected);
  await page.getByLabel('日付タイトル').focus();await expect(page.getByLabel('日付タイトル')).toHaveCSS('outline-offset','3px');
  await page.getByLabel('メモ').focus();await expect(page.getByLabel('メモ')).toHaveCSS('outline-offset','3px');
  await page.reload();await day(page);await expect(page.locator('button.elapsed-content')).toHaveText(`${longTitle}（1時間）`);
});

test('カレンダーの点は時刻または空白以外の日付タイトルで表示し、即時更新と入出力で保持する',async({page},info)=>{
  const data=fixture();data.days['2026-11-02']={title:'  過去の日付タイトル　',memo:'',entries:[]};
  data.days['2026-11-03']={title:'',memo:'メモだけ',entries:[]};
  data.days['2026-11-04']={title:' \t　\u00a0 ',memo:'',entries:[]};
  data.days['2026-11-05']={title:'',memo:'',entries:[{id:'c',time:'09:00',nextDay:false,freeTitle:'時刻のみ',titleId:null,elapsedTitle:''}]};
  await stored(page,data);await page.reload();
  const indicator=async(key:string,visible:boolean)=>{
    const button=page.getByRole('button',{name:new RegExp(`^${key}`)});
    await expect(button.locator('.event-dot')).toHaveCSS('visibility',visible?'visible':'hidden');
    expect((await button.getAttribute('aria-label'))!.includes('予定あり')).toBe(visible);
  };
  for(const [key,visible] of [['2026-11-02',true],['2026-11-03',false],['2026-11-04',false],['2026-11-05',true],[today,true],['2026-11-07',false]] as const)await indicator(key,visible);
  expect(await stored(page)).toEqual(data);
  await day(page,'2026-11-07');await page.getByLabel('日付タイトル').fill('  新しいタイトル　');await page.getByRole('button',{name:'カレンダーに戻る'}).click();await indicator('2026-11-07',true);
  expect((await stored(page)).days['2026-11-07'].title).toBe('  新しいタイトル　');
  for(const title of ['', ' \t　 ']){
    await day(page,'2026-11-07');await page.getByLabel('日付タイトル').fill(title);await page.getByRole('button',{name:'カレンダーに戻る'}).click();await indicator('2026-11-07',false);
  }
  await day(page,'2026-11-07');await add(page,'08:00','追加した時刻');await page.getByRole('button',{name:'カレンダーに戻る'}).click();await indicator('2026-11-07',true);
  await day(page,'2026-11-07');await page.getByRole('button',{name:'08:00を修正'}).click();await page.getByRole('button',{name:'削除',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'削除',exact:true}).click();
  await page.getByRole('button',{name:'カレンダーに戻る'}).click();await indicator('2026-11-07',false);
  await day(page);await page.getByLabel('日付タイトル').fill('');await page.getByRole('button',{name:'カレンダーに戻る'}).click();await indicator(today,true);
  const saved=await stored(page);expect(saved.days[today]).toEqual({...data.days[today],title:''});expect(saved.days['2026-11-02']).toEqual(data.days['2026-11-02']);
  await manage(page);const backup=await exported(page,info.outputPath('calendar-backup.json'));expect(backup.data).toEqual(saved);
  await page.getByLabel('バックアップJSON').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});await page.getByRole('button',{name:'置き換えて復元'}).click();
  await indicator('2026-11-02',true);await indicator('2026-11-03',false);await indicator('2026-11-04',false);await indicator('2026-11-05',true);await indicator(today,true);await indicator('2026-11-07',false);
  expect(await stored(page)).toEqual(saved);
});

const menuOrder=['予定タイトル一覧','プリセット管理','データ管理','AI確認用コピー','この日の予定を全削除','更新履歴'];
const menuItems=(page:Page)=>page.locator('.menu-items button').allTextContents();
test('全削除は日別画面のメニューだけに赤字で表示し、時刻がない日は「削除する予定がありません」と表示する',async({page})=>{
  await page.getByRole('button',{name:'メニュー',exact:true}).click();expect(await menuItems(page)).toEqual(['予定タイトル一覧','プリセット管理','データ管理','更新履歴']);await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await openList(page);await page.getByRole('button',{name:'メニュー',exact:true}).click();await expect(page.getByRole('button',{name:'この日の予定を全削除'})).toHaveCount(0);await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await page.getByRole('button',{name:/11月7日/}).click();await page.getByLabel('日付タイトル').fill('タイトルだけ');await page.getByLabel('メモ').fill('メモだけ');await page.getByRole('button',{name:'メニュー',exact:true}).click();
  expect(await menuItems(page)).toEqual(menuOrder);
  const button=page.getByRole('button',{name:'この日の予定を全削除',exact:true});expect(await button.evaluate(el=>getComputedStyle(el).color)).toBe('rgb(239, 123, 114)');
  const before=await stored(page);await button.click();
  await expect(page.getByRole('status')).toHaveText('削除する予定がありません');await expect(page.locator('dialog[open]')).toHaveCount(0);expect(await stored(page)).toEqual(before);
  await manage(page,'予定タイトル一覧');await page.getByRole('button',{name:'メニュー',exact:true}).click();await expect(page.getByRole('button',{name:'この日の予定を全削除'})).toHaveCount(0);await expect(page.getByRole('button',{name:/プリセット作成|プリセット読み込み/})).toHaveCount(0);await expect(page.getByRole('button',{name:'プリセット管理',exact:true})).toBeVisible();
});

test('全削除は確認画面で件数を示し、キャンセルでは消さず、保存失敗時は残し、削除後は再起動しても空のまま',async({browser},info)=>{
  const profile=info.outputPath('profile'),browserType=browser.browserType();
  const launch=async()=>{const context=await browserType.launchPersistentContext(profile,{headless:true,offline:true,viewport:{width:320,height:740},isMobile:true,hasTouch:true,locale:'ja-JP',timezoneId:'Asia/Tokyo',args:['--disable-breakpad','--disable-crash-reporter',`--crash-dumps-dir=${info.outputPath('crashes')}`]});const page=context.pages()[0];await open(page);return {context,page};};
  let {context,page}=await launch();
  const data=fixture();data.days['2026-11-07']={title:'翌日',memo:'翌日のメモ',entries:[{id:'c',time:'09:00',nextDay:false,freeTitle:'別の日',titleId:null,elapsedTitle:'別の区間'}]};data.featureMemo='改善案';
  await stored(page,data);await page.reload();await day(page);
  const openConfirm=async()=>{await page.getByRole('button',{name:'メニュー',exact:true}).click();await page.getByRole('button',{name:'この日の予定を全削除',exact:true}).click();return page.getByRole('dialog',{name:'予定を全削除',exact:true});};
  let dialog=await openConfirm();
  await expect(dialog.locator('.confirm-text')).toHaveText('11月6日（金）の時刻2件と、経過時間タイトル1件を削除します。日付タイトルとメモは残ります。');
  await expect(dialog.getByRole('button')).toHaveText(['','キャンセル','削除']);expect(await dialog.getByRole('button',{name:'削除',exact:true}).evaluate(el=>el.className)).toBe('danger-fill');
  await dialog.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(page.locator('.time-row')).toHaveCount(2);expect(await stored(page)).toEqual(data);
  dialog=await openConfirm();
  await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;let fail=true;IDBObjectStore.prototype.put=function(value,key){if(fail&&key==='data'){fail=false;throw new DOMException('Full','QuotaExceededError');}return original.call(this,value,key);};});
  await dialog.getByRole('button',{name:'削除',exact:true}).click();await expect(dialog).toBeVisible();await expect(dialog.getByRole('alert')).toContainText('容量');expect(await stored(page)).toEqual(data);await expect(page.locator('.time-row')).toHaveCount(2);
  await dialog.getByRole('button',{name:'削除',exact:true}).click();await expect(dialog).toHaveCount(0);
  await expect(page.locator('.time-row,.elapsed-row')).toHaveCount(0);await expect(page.getByLabel('日付タイトル')).toHaveValue('通常日');await expect(page.getByLabel('メモ')).toHaveValue(data.days[today].memo);
  const expected={...data,days:{...data.days,[today]:{...data.days[today],entries:[]}}};expect(await stored(page)).toEqual(expected);
  await context.close();({context,page}=await launch());
  await day(page);await expect(page.locator('.time-row,.elapsed-row')).toHaveCount(0);await expect(page.getByLabel('日付タイトル')).toHaveValue('通常日');expect(await stored(page)).toEqual(expected);
  await context.close();
});

test('全削除の確認画面は年が違う日に年を付け、経過時間タイトル0件は表示せず、320/390/412pxで崩れない',async({page})=>{
  const data=fixture();data.days['2025-11-06']={title:'',memo:'',entries:[{id:'old',time:'08:00',nextDay:false,freeTitle:'去年の予定',titleId:null,elapsedTitle:''}]};await stored(page,data);await page.reload();
  for(let i=0;i<12;i++)await page.getByRole('button',{name:'前月',exact:true}).click(); await expect(page.locator('.month-navigation')).toContainText('2025');
  await day(page,'2025-11-06');
  for(const width of [320,390,412]){
    await page.setViewportSize({width,height:740});
    await page.getByRole('button',{name:'メニュー',exact:true}).click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole('button',{name:'この日の予定を全削除',exact:true}).click();const dialog=page.getByRole('dialog',{name:'予定を全削除',exact:true});
    await expect(dialog.locator('.confirm-text')).toHaveText('2025年11月6日（木）の時刻1件を削除します。日付タイトルとメモは残ります。');
    const layout=await dialog.evaluate(el=>{const box=el.querySelector('section')!.getBoundingClientRect(),buttons=[...el.querySelectorAll('.confirm-actions button')].map(b=>b.getBoundingClientRect());return{left:box.left,right:box.right,overflow:el.scrollWidth>el.clientWidth,rowY:new Set(buttons.map(b=>Math.round(b.top))).size,inside:buttons.every(b=>b.left>=box.left&&b.right<=box.right)};});
    expect(layout.left).toBeGreaterThanOrEqual(0);expect(layout.right).toBeLessThanOrEqual(width);expect(layout.overflow).toBe(false);expect(layout.rowY).toBe(1);expect(layout.inside).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await dialog.getByRole('button',{name:'キャンセル',exact:true}).click();
  }
  expect(await stored(page)).toEqual(data);
});

const monthIs=async(page:Page,year:number,month:number)=>{await expect(page.locator('.year-label')).toHaveText(String(year));await expect(page.locator('.month-navigation h2')).toHaveText(`${month}月`);};
test('カレンダー画面だけヘッダーを表示せず、メニューボタンは「今月」の右にあり、320/390/412pxで崩れない',async({page})=>{
  await expect(page.locator('.app-header')).toHaveCount(0);await expect(page.locator('h1')).toHaveCount(0);await expect(page.getByRole('button',{name:'前月',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'翌月'})).toHaveCount(0);await expect(page.getByRole('button',{name:'予定一覧',exact:true})).toHaveCount(0);
  const controls=page.locator('.month-controls button'),labels=()=>controls.evaluateAll(list=>list.map(b=>b.getAttribute('aria-label')??b.textContent));
  expect(await labels()).toEqual(['前月','メニュー']);await swipe(page,-120);await monthIs(page,2026,12);expect(await labels()).toEqual(['前月','今月','メニュー']);
  for(const width of [320,390,412]){
    await page.setViewportSize({width,height:740});
    const layout=await page.evaluate(()=>{const r=(s:string)=>document.querySelector(s)!.getBoundingClientRect(),label=r('.month-navigation>div:first-child'),today=[...document.querySelectorAll('.month-controls button')].map(b=>b.getBoundingClientRect()),menu=today[2];return{overlap:label.right>today[0].left,order:today[0].right<=today[1].left&&today[1].right<=menu.left,menu:[menu.width,menu.height],sameRow:Math.abs((today[1].top+today[1].height/2)-(menu.top+menu.height/2))<1,inside:menu.right<=innerWidth,scroll:document.documentElement.scrollWidth<=innerWidth};});
    expect(layout).toEqual({overlap:false,order:true,menu:[44,44],sameRow:true,inside:true,scroll:true});
  }
  await swipe(page,120);await monthIs(page,2026,11);
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await expect(page.getByRole('dialog',{name:'メニュー',exact:true})).toBeVisible();expect(await page.locator('.menu-items button').allTextContents()).toEqual(['予定タイトル一覧','プリセット管理','データ管理','更新履歴']);await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await openList(page);await expect(page.locator('.app-header')).toHaveCount(1);await expect(page.locator('h1')).toHaveText('予定一覧');await page.getByRole('button',{name:'カレンダーに戻る'}).click();await expect(page.locator('.app-header')).toHaveCount(0);
  await day(page);await expect(page.locator('h1')).toHaveText('11月6日');await expect(page.locator('.app-header').getByRole('button',{name:'メニュー',exact:true})).toBeVisible();
  await manage(page,'予定タイトル一覧');await expect(page.locator('h1')).toHaveText('予定タイトル一覧');await page.getByRole('button',{name:'管理画面を閉じる'}).click();
  await page.getByRole('button',{name:'カレンダーに戻る'}).click();await expect(page.locator('.app-header')).toHaveCount(0);
});
test('左右のスワイプで月を切り替え、縦・短い動き・画面端からでは切り替えず、スワイプ後は日付を開かない',async({page})=>{
  await monthIs(page,2026,11);
  await swipe(page,-120);await monthIs(page,2026,12);await expect(page.getByRole('region',{name:'日別予定'})).toHaveCount(0);
  await swipe(page,120);await monthIs(page,2026,11);await page.getByRole('button',{name:'前月',exact:true}).click(); await monthIs(page,2026,10);
  await swipe(page,120);await swipe(page,120);await monthIs(page,2026,8);await page.getByRole('button',{name:'今月',exact:true}).click();await monthIs(page,2026,11);
  await swipe(page,0,-160);await swipe(page,60,120);await swipe(page,-40);await monthIs(page,2026,11);
  await swipe(page,120,0,12);await swipe(page,-120,0,300);await monthIs(page,2026,11);
  await expect(page.getByRole('region',{name:'月間カレンダー'})).toBeVisible();await expect(page.getByRole('region',{name:'日別予定'})).toHaveCount(0);
  await page.getByRole('button',{name:/^2026-11-12/}).tap();await expect(page.getByRole('region',{name:'日別予定'})).toBeVisible();await expect(page.locator('h1')).toHaveText('11月12日');
});
test('← →キーとマウスのドラッグでも月を切り替え、切り替え時は横にスライドする（動きを減らす設定では動かさない）',async({page})=>{
  await page.keyboard.press('ArrowRight');await monthIs(page,2026,12);await expect(page.locator('.calendar-grid')).toHaveClass(/slide-next/);
  await page.keyboard.press('ArrowLeft');await monthIs(page,2026,11);await page.getByRole('button',{name:'前月',exact:true}).click(); await monthIs(page,2026,10);await expect(page.locator('.calendar-grid')).toHaveClass(/slide-prev/);
  expect(await page.locator('.calendar-grid').evaluate(el=>getComputedStyle(el).animationName)).toBe('slide-prev');
  const box=(await page.locator('.calendar-grid').boundingBox())!,y=box.y+box.height/2;
  await page.mouse.move(box.x+box.width-40,y);await page.mouse.down();await page.mouse.move(box.x+box.width/2,y,{steps:5});await page.mouse.move(box.x+40,y,{steps:5});await page.mouse.up();
  await monthIs(page,2026,11);await expect(page.getByRole('region',{name:'日別予定'})).toHaveCount(0);
  await page.emulateMedia({reducedMotion:'reduce'});await page.keyboard.press('ArrowRight');await monthIs(page,2026,12);expect(await page.locator('.calendar-grid').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await page.keyboard.press('ArrowRight');await monthIs(page,2026,12);await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await page.getByRole('button',{name:/^2026-12-01/}).click();await expect(page.locator('h1')).toHaveText('12月1日');
});
test('全体メモはカレンダーの下に保存済みの内容をそのまま表示し、月をスワイプしても動かず、日別画面のメモ欄と区別できる',async({page})=>{
  const data=fixture();data.featureMemo='保存済みの\n  全体メモ';await stored(page,data);await page.reload();
  const memo=page.getByRole('textbox',{name:'全体メモ',exact:true});await expect(memo).toHaveValue('保存済みの\n  全体メモ');await expect(page.getByRole('textbox',{name:'メモ',exact:true})).toHaveCount(0);
  const grid=(await page.locator('.calendar-grid').boundingBox())!,box=(await memo.boundingBox())!;expect(box.y).toBeGreaterThan(grid.y+grid.height);
  expect(await page.locator('.calendar-swipe').evaluate(el=>el.contains(document.querySelector('.feature-memo')))).toBe(false);
  await swipe(page,-120);await monthIs(page,2026,12);expect(await page.locator('.feature-memo').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');expect((await memo.boundingBox())!.x).toBe(box.x);await expect(memo).toHaveValue('保存済みの\n  全体メモ');
  await memo.focus();await page.keyboard.press('ArrowLeft');await monthIs(page,2026,12);
  await page.getByRole('button',{name:'今月',exact:true}).click();await day(page);await expect(page.getByRole('textbox',{name:'メモ',exact:true})).toHaveValue(data.days[today].memo);await expect(page.getByRole('textbox',{name:'全体メモ',exact:true})).toHaveCount(0);
  expect(await stored(page)).toEqual(data);
});test('ページ全体の下スワイプで再読み込みしないよう html と body の overscroll-behavior-y を none にし、画面内の縦スクロールと月のスワイプは今までどおり',async({page})=>{
  const overscroll=()=>page.evaluate(()=>[getComputedStyle(document.documentElement).overscrollBehaviorY,getComputedStyle(document.body).overscrollBehaviorY]);
  expect(await overscroll()).toEqual(['none','none']);
  await swipe(page,0,200);await monthIs(page,2026,11);await swipe(page,-120);await monthIs(page,2026,12);await page.getByRole('button',{name:'今月',exact:true}).click();await expect(page.getByRole('button',{name:'今月',exact:true})).toHaveCount(0);
  for(const width of [320,390,412]){await page.setViewportSize({width,height:740});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.setViewportSize({width:320,height:740});
  await openList(page);const list=page.locator('.date-scroll');const top=await list.evaluate(el=>el.scrollTop);await list.hover();await page.mouse.wheel(0,400);await expect.poll(()=>list.evaluate(el=>el.scrollTop)).toBeGreaterThan(top);expect(await overscroll()).toEqual(['none','none']);
  await page.getByRole('button',{name:'カレンダーに戻る'}).click();await day(page);const memo=page.getByLabel('メモ',{exact:true});await memo.fill('行\n'.repeat(80));await memo.hover();await page.mouse.wheel(0,300);await expect.poll(()=>memo.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await expect(page.getByRole('dialog',{name:'メニュー',exact:true})).toBeVisible();expect(await overscroll()).toEqual(['none','none']);await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await page.getByRole('button',{name:'カレンダーに戻る'}).click();await expect(page.getByRole('textbox',{name:'全体メモ',exact:true})).toBeVisible();expect(await overscroll()).toEqual(['none','none']);
});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64');
// 1000×500 の画像を作る（表示サイズと縦横比の確認用）。
const wideImage=async(page:Page)=>Buffer.from((await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1000;c.height=500;const g=c.getContext('2d')!;g.fillStyle='#4a90d9';g.fillRect(0,0,1000,500);return c.toDataURL('image/png');})).split(',')[1],'base64');
const chooseImages=async(page:Page,files:{name:string;buffer:Buffer}[])=>{const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'画像追加',exact:true}).click();await (await chooser).setFiles(files.map(f=>({...f,mimeType:'image/png'})));};
const images=(page:Page)=>page.getByRole('group',{name:'画像'}).getByRole('img');
test('＋ですぐ新規時刻入力を開き、カードの下の「画像追加」で画像を保存しても入力中の内容は残る。画像は縦に並び、横幅の90%で縦横比を保つ',async({page},info)=>{
  const data=fixture();await stored(page,data);await page.reload();await day(page);
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();const card=page.getByRole('dialog',{name:'新規時刻入力',exact:true});await expect(card).toBeVisible();
  const add=page.getByRole('button',{name:'画像追加',exact:true});
  const place=await page.evaluate(()=>{const s=document.querySelector('dialog[open]>section')!.getBoundingClientRect(),b=[...document.querySelectorAll('dialog[open] button')].find(x=>x.textContent==='画像追加')!.getBoundingClientRect();return{below:b.top>=s.bottom,right:Math.abs(b.right-s.right)<1};});
  expect(place.below).toBe(true);expect(place.right).toBe(true);
  await page.getByLabel('時刻',{exact:true}).fill('07:15');await page.getByLabel('自由入力タイトル').fill('途中の入力');
  const wide=await wideImage(page);await chooseImages(page,[{name:'wide.png',buffer:wide},{name:'small.png',buffer:png}]);
  await expect(images(page)).toHaveCount(2);await expect(card).toBeVisible();await expect(page.getByLabel('時刻',{exact:true})).toHaveValue('07:15');await expect(page.getByLabel('自由入力タイトル')).toHaveValue('途中の入力');
  expect(await stored(page)).toEqual(data);
  const chooser=page.waitForEvent('filechooser');await add.click();await (await chooser).setFiles([]);await expect(images(page)).toHaveCount(2);await expect(card).toBeVisible();await expect(card.getByRole('alert')).toHaveCount(0);
  await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(value,key){if(String(key).startsWith('image:')){IDBObjectStore.prototype.put=original;throw new DOMException('Full','QuotaExceededError');}return original.call(this,value,key);};});
  await chooseImages(page,[{name:'fail.png',buffer:png}]);await expect(card.getByRole('alert')).toContainText('容量');await expect(images(page)).toHaveCount(2);await expect(card).toBeVisible();await expect(page.getByLabel('自由入力タイトル')).toHaveValue('途中の入力');
  await page.getByRole('button',{name:'決定',exact:true}).click();await expect(card).toHaveCount(0);await expect(page.locator('.time-row .entry-title')).toContainText(['途中の入力']);
  await page.getByRole('button',{name:'07:15を修正'}).click();await expect(page.getByRole('dialog',{name:'時刻の修正'})).toBeVisible();await expect(add).toHaveCount(0);await page.getByRole('button',{name:'キャンセル',exact:true}).click();
  for(const width of [320,390,412]){
    await page.setViewportSize({width,height:740});
    const layout=await page.locator('.day-images img').evaluateAll(list=>list.map(el=>{const r=el.getBoundingClientRect();return{w:r.width,h:r.height,center:r.left+r.width/2};}));
    expect(layout[0].w).toBeCloseTo(Math.min(width*0.9,432),0);expect(layout[0].h).toBeCloseTo(layout[0].w/2,0);expect(layout[0].center).toBeCloseTo(width/2,0);
    expect(layout[1]).toMatchObject({w:1,h:1});expect(layout[1].center).toBeCloseTo(width/2,0);
    const order=await page.locator('.day-images img').evaluateAll(list=>list.map(el=>el.getBoundingClientRect().top));expect(order[1]).toBeGreaterThan(order[0]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await images(page).first().click();await expect(page.locator('dialog[open]')).toHaveCount(0);
  const order=await page.locator('.day-detail').evaluate(el=>[...el.querySelectorAll('.timeline,.day-images,.day-memo')].map(e=>e.className));expect(order).toEqual(['timeline','day-images','day-memo']);
  await page.reload();await day(page);await expect(images(page)).toHaveCount(2);await page.getByRole('button',{name:'カレンダーに戻る'}).click();await day(page,'2026-11-07');await expect(images(page)).toHaveCount(0);
  await manage(page);const backup=await exported(page,info.outputPath('images-backup.json'));expect(JSON.stringify(backup)).not.toContain('image');
  expect(await page.evaluate(()=>document.querySelector('meta[http-equiv="Content-Security-Policy"]')!.getAttribute('content'))).toMatch(/img-src data: blob:;.*connect-src 'none'/);
});
// 画像の長押しメニュー（タイトル変更／並び替え／削除）。
const imageMenu=(page:Page)=>page.getByRole('dialog',{name:'画像',exact:true});
const imageKeys=(page:Page)=>page.evaluate(async()=>{const r=indexedDB.open(`hibi-timeline-v2:file:${location.pathname}`,1);const db=await new Promise<IDBDatabase>(ok=>{r.onsuccess=()=>ok(r.result);});const all=await new Promise<any[]>(ok=>{const q=db.transaction('app').objectStore('app').getAll(IDBKeyRange.bound('image:','image:￿'));q.onsuccess=()=>ok(q.result);});db.close();return all.map(i=>({id:i.id,title:i.title,order:i.order,createdAt:i.createdAt}));});
test('画像は長押し（マウス・タッチ）や右クリックでメニューを出し、動かした長押しでは出さない。削除は確認してから行い、失敗時は残してエラー',async({page})=>{
  await day(page);await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await chooseImages(page,[{name:'a.png',buffer:png},{name:'b.png',buffer:png},{name:'c.png',buffer:png}]);await expect(images(page)).toHaveCount(3);await page.getByRole('button',{name:'キャンセル',exact:true}).click();
  await page.evaluate(()=>{for(const img of document.querySelectorAll('.day-images img'))(img as HTMLImageElement).style.cssText='width:200px;height:120px';});
  expect(await images(page).first().evaluate(el=>[getComputedStyle(el).userSelect,(el as HTMLImageElement).draggable])).toEqual(['none',false]);
  const menu=imageMenu(page),confirm=page.getByRole('dialog',{name:'画像を削除',exact:true});
  const box=(await images(page).first().boundingBox())!,cx=box.x+box.width/2,cy=box.y+box.height/2;
  await page.mouse.move(cx,cy);await page.mouse.down();await page.waitForTimeout(250);await page.mouse.up();await expect(menu).toHaveCount(0);
  await page.mouse.down();await page.waitForTimeout(800);await expect(menu).toBeVisible();await page.mouse.up();
  expect(await menu.locator('.menu-items button').allTextContents()).toEqual(['タイトル変更','並び替え','削除']);expect(await menu.getByRole('button',{name:'削除',exact:true}).evaluate(el=>getComputedStyle(el).color)).toBe('rgb(239, 123, 114)');
  await menu.getByRole('button',{name:'削除',exact:true}).click();
  await expect(confirm.locator('.confirm-text')).toHaveText('この画像を削除しますか？');await expect(confirm.getByRole('button')).toHaveText(['','キャンセル','削除']);expect(await confirm.getByRole('button',{name:'削除',exact:true}).evaluate(el=>el.className)).toBe('danger-fill');
  await confirm.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(confirm).toHaveCount(0);await expect(images(page)).toHaveCount(3);
  const prevented=await images(page).nth(1).evaluate(el=>{const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});el.dispatchEvent(e);return e.defaultPrevented;});expect(prevented).toBe(true);await expect(menu).toBeVisible();await menu.getByRole('button',{name:'閉じる',exact:true}).click();
  await images(page).nth(1).click({button:'right'});await expect(menu).toBeVisible();await menu.getByRole('button',{name:'閉じる',exact:true}).click();
  const session=await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy}]});for(let i=1;i<=4;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx,y:cy-i*10}]});await page.waitForTimeout(800);await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(menu).toHaveCount(0);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy}]});await page.waitForTimeout(800);await expect(menu).toBeVisible();await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await session.detach();
  expect(await imageKeys(page)).toHaveLength(3);
  await menu.getByRole('button',{name:'削除',exact:true}).click();
  await page.evaluate(()=>{const original=IDBObjectStore.prototype.delete;IDBObjectStore.prototype.delete=function(key){IDBObjectStore.prototype.delete=original;throw new DOMException('失敗','UnknownError');};});
  await confirm.getByRole('button',{name:'削除',exact:true}).click();await expect(confirm.getByRole('alert')).toBeVisible();await expect(confirm).toBeVisible();await expect(images(page)).toHaveCount(3);
  await confirm.getByRole('button',{name:'削除',exact:true}).click();await expect(confirm).toHaveCount(0);await expect(images(page)).toHaveCount(2);
  await images(page).first().click({button:'right'});await expect(menu.locator('.menu-items button')).toHaveText(['タイトル変更','並び替え','削除']);await menu.getByRole('button',{name:'削除',exact:true}).click();await confirm.getByRole('button',{name:'削除',exact:true}).click();await expect(images(page)).toHaveCount(1);
  await images(page).first().click({button:'right'});await expect(menu.locator('.menu-items button')).toHaveText(['タイトル変更','削除']);await menu.getByRole('button',{name:'閉じる',exact:true}).click();
  await page.reload();await day(page);await expect(images(page)).toHaveCount(1);
});
test('画像のタイトルを変更（空欄で消す・前後の空白を除く）でき、画像のすぐ上に小さく表示し、長いタイトルは省略してタップで全文。失敗時はカード内にエラー',async({page})=>{
  await day(page);await page.getByRole('button',{name:'時刻を追加',exact:true}).click();const wide=await wideImage(page);await chooseImages(page,[{name:'w.png',buffer:wide},{name:'s.png',buffer:png}]);await page.getByRole('button',{name:'キャンセル',exact:true}).click();
  await expect(page.locator('.image-title')).toHaveCount(0);expect((await imageKeys(page)).every(i=>i.title===undefined)).toBe(true);
  const menu=imageMenu(page),setTitle=async(index:number,title:string)=>{await images(page).nth(index).click({button:'right'});await menu.getByRole('button',{name:'タイトル変更',exact:true}).click();const card=page.getByRole('dialog',{name:'タイトル変更',exact:true});await card.getByLabel('タイトル').fill(title);await card.getByRole('button',{name:'決定',exact:true}).click();return card;};
  await images(page).first().click({button:'right'});await menu.getByRole('button',{name:'タイトル変更',exact:true}).click();await expect(page.getByRole('dialog',{name:'タイトル変更'}).getByLabel('タイトル')).toHaveValue('');await page.getByRole('button',{name:'キャンセル',exact:true}).click();
  let card=await setTitle(0,'  朝の予定表  ');await expect(card).toHaveCount(0);await expect(page.locator('.image-title')).toHaveText(['朝の予定表']);
  expect((await imageKeys(page)).find(i=>i.title)!.title).toBe('朝の予定表');
  const long='とても長いタイトル'.repeat(12);card=await setTitle(0,long);
  for(const width of [320,390,412]){
    await page.setViewportSize({width,height:740});
    const layout=await page.locator('.day-image-item').first().evaluate(el=>{const cap=el.querySelector('figcaption')!.getBoundingClientRect(),img=el.querySelector('img')!.getBoundingClientRect(),c=getComputedStyle(el.querySelector('figcaption')!);return{above:cap.bottom<=img.top+0.5,left:Math.abs(cap.left-img.left)<1,width:cap.width<=img.width+1,single:cap.height<30,font:c.fontSize,ellipsis:c.textOverflow};});
    expect(layout).toEqual({above:true,left:true,width:true,single:true,font:'12px',ellipsis:'ellipsis'});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  const caption=page.locator('.image-title').first();await caption.click();await expect(caption).toHaveClass(/expanded/);expect(await caption.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThan(30);await caption.click();await expect(caption).not.toHaveClass(/expanded/);
  card=await setTitle(1,'短い');await expect(page.locator('.image-title').nth(1)).toHaveText('短い');
  const smallCaption=page.locator('.image-title').nth(1);await page.evaluate(()=>{const img=document.querySelectorAll('.day-images img')[1] as HTMLImageElement;img.style.width='200px';});await smallCaption.click();await expect(smallCaption).not.toHaveClass(/expanded/);
  await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(value,key){if(String(key).startsWith('image:')){IDBObjectStore.prototype.put=original;throw new DOMException('Full','QuotaExceededError');}return original.call(this,value,key);};});
  card=await setTitle(1,'失敗する');await expect(card.getByRole('alert')).toContainText('容量');await expect(card).toBeVisible();await card.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(page.locator('.image-title').nth(1)).toHaveText('短い');
  card=await setTitle(1,'   ');await expect(card).toHaveCount(0);await expect(page.locator('.image-title')).toHaveCount(1);expect((await imageKeys(page)).filter(i=>'title' in i&&i.title!==undefined)).toHaveLength(1);
  await page.reload();await day(page);await expect(page.locator('.image-title')).toHaveText([long]);
});
test('画像の並び替え：サムネイルとタイトルの一覧をドラッグし「決定」で保存、キャンセル・カード外では元の順。既存の画像（タイトル・並び順なし）も追加順で扱う',async({page})=>{
  await day(page);
  // タイトルと並び順のない既存の画像（旧形式）を、追加した順と違う順で直接保存しておく。
  const wide=await wideImage(page);
  await page.evaluate(async([a,b])=>{const toBlob=async(b64:string)=>new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'image/png'});const r=indexedDB.open(`hibi-timeline-v2:file:${location.pathname}`,1);const db=await new Promise<IDBDatabase>(ok=>{r.onsuccess=()=>ok(r.result);});const blobs=[await toBlob(a),await toBlob(b),await toBlob(a)];await new Promise<void>(ok=>{const tx=db.transaction('app','readwrite'),s=tx.objectStore('app');[['old2',2000,1],['old1',1000,0],['old3',3000,2]].forEach(([id,createdAt,i])=>s.put({id,date:'2026-11-06',blob:blobs[i as number],createdAt},`image:2026-11-06:${id}`));tx.oncomplete=()=>ok();});db.close();},[wide.toString('base64'),png.toString('base64')]);
  await page.reload();await day(page);
  expect(await imageKeys(page)).toEqual(expect.arrayContaining([expect.objectContaining({id:'old1',title:undefined,order:undefined})]));
  await expect(images(page)).toHaveCount(3);const order=()=>page.locator('.day-images img').evaluateAll(list=>list.map(el=>(el as HTMLImageElement).naturalWidth));
  expect(await order()).toEqual([1000,1,1000]);
  const menu=imageMenu(page);
  await images(page).first().click({button:'right'});await menu.getByRole('button',{name:'タイトル変更',exact:true}).click();await page.getByRole('dialog',{name:'タイトル変更'}).getByLabel('タイトル').fill('最初');await page.getByRole('button',{name:'決定',exact:true}).click();
  await images(page).nth(1).click({button:'right'});await menu.getByRole('button',{name:'並び替え',exact:true}).click();const sorter=page.getByRole('dialog',{name:'並び替え',exact:true});
  await expect(sorter.locator('.image-order-title')).toHaveText(['最初','画像2','画像3']);await expect(sorter.locator('img.image-thumb')).toHaveCount(3);
  await drag(page,0,2);await expect(sorter.locator('.image-order-title')).toHaveText(['画像2','画像3','最初']);await sorter.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(sorter).toHaveCount(0);
  await expect(page.locator('.image-title')).toHaveText(['最初']);expect((await imageKeys(page)).every(i=>i.order===undefined)).toBe(true);
  await images(page).nth(1).click({button:'right'});await menu.getByRole('button',{name:'並び替え',exact:true}).click();await drag(page,0,2);await page.mouse.click(2,2);await expect(sorter).toHaveCount(0);expect((await imageKeys(page)).every(i=>i.order===undefined)).toBe(true);
  await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(value,key){if(String(key).startsWith('image:')){IDBObjectStore.prototype.put=original;throw new DOMException('Full','QuotaExceededError');}return original.call(this,value,key);};});
  await images(page).nth(1).click({button:'right'});await menu.getByRole('button',{name:'並び替え',exact:true}).click();await drag(page,0,2);await sorter.getByRole('button',{name:'決定',exact:true}).click();await expect(sorter.getByRole('alert')).toContainText('容量');await expect(sorter).toBeVisible();
  expect((await imageKeys(page)).every(i=>i.order===undefined)).toBe(true);await sorter.getByRole('button',{name:'キャンセル',exact:true}).click();expect(await order()).toEqual([1000,1,1000]);
  await images(page).nth(1).click({button:'right'});await menu.getByRole('button',{name:'並び替え',exact:true}).click();await drag(page,0,2);await sorter.getByRole('button',{name:'決定',exact:true}).click();await expect(sorter).toHaveCount(0);
  expect(await order()).toEqual([1,1000,1000]);await expect(page.locator('.image-title')).toHaveCount(1);expect(await page.locator('.day-image-item').nth(2).locator('.image-title').textContent()).toBe('最初');
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await chooseImages(page,[{name:'n.png',buffer:png}]);await page.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(images(page)).toHaveCount(4);
  await page.reload();await day(page);expect(await order()).toEqual([1,1000,1000,1]);expect(await page.locator('.day-image-item').nth(2).locator('.image-title').textContent()).toBe('最初');
  const saved=await imageKeys(page);expect(saved.filter(i=>typeof i.order==='number').map(i=>i.order).sort()).toEqual([0,1,2]);
  await manage(page);const backup=await exported(page,test.info().outputPath('b.json'));expect(JSON.stringify(backup)).not.toContain('image');
});
// 日別画面：メニュー →「プリセット管理」→ 選択画面の項目。
const presetMenu=async(page:Page,item:string)=>{await page.getByRole('button',{name:'メニュー',exact:true}).click();await page.getByRole('button',{name:'プリセット管理',exact:true}).click();await page.getByRole('dialog',{name:'プリセット管理',exact:true}).getByRole('button',{name:item,exact:true}).click();};
test('日別画面の「プリセット管理」から作成（同名は上書き確認）・読み込み（上書き／追加／キャンセル）ができ、読み込み画面には名前変更・削除がない',async({page})=>{
  const data=fixture();await stored(page,data);await page.reload();
  await day(page,'2026-11-07');await page.getByRole('button',{name:'メニュー',exact:true}).click();
  expect(await menuItems(page)).toEqual(menuOrder);await page.getByRole('button',{name:'プリセット管理',exact:true}).click();
  const choose=page.getByRole('dialog',{name:'プリセット管理',exact:true});expect(await choose.locator('.menu-items button').allTextContents()).toEqual(['プリセット作成','プリセット読み込み','プリセットの編集']);
  await expect(choose.getByRole('button',{name:'プリセット作成',exact:true})).toBeDisabled();await choose.getByRole('button',{name:'プリセット読み込み',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'プリセット読み込み'})).toContainText('プリセットがありません');await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await page.getByRole('button',{name:'カレンダーに戻る'}).click();await day(page);
  const create=async(name:string)=>{await presetMenu(page,'プリセット作成');await page.getByLabel('名前',{exact:true}).fill(name);await page.getByRole('button',{name:'保存',exact:true}).click();};
  await create('夜勤');await expect(page.getByRole('status')).toHaveText('プリセット「夜勤」を保存しました');await expect(page.locator('dialog[open]')).toHaveCount(0);
  let saved=await stored(page);expect(saved.presets).toHaveLength(1);expect(saved.presets![0]).toMatchObject({name:'夜勤',entries:[{time:'23:00',nextDay:false,freeTitle:'夜の',titleId:'title-2',elapsedTitle:'深夜作業'},{time:'01:30',nextDay:true,freeTitle:'終了',titleId:null,elapsedTitle:''}]});expect(saved.days).toEqual(data.days);
  await create('夜勤');await expect(page.getByRole('dialog',{name:'プリセットを上書き'})).toContainText('「夜勤」はすでにあります。上書きしますか？');await page.getByRole('button',{name:'キャンセル',exact:true}).click();await page.getByRole('button',{name:'キャンセル',exact:true}).click();expect(await stored(page)).toEqual(saved);
  await create('夜勤');await page.getByRole('button',{name:'上書き',exact:true}).click();await expect(page.locator('dialog[open]')).toHaveCount(0);expect((await stored(page)).presets).toHaveLength(1);
  const load=async(key:string)=>{await page.getByRole('button',{name:'カレンダーに戻る'}).click();await day(page,key);await presetMenu(page,'プリセット読み込み');};
  await load('2026-11-07');const loadDialog=page.getByRole('dialog',{name:'プリセット読み込み'});await expect(loadDialog.getByRole('button',{name:'夜勤を読み込む'})).toContainText('夜勤2件');
  await expect(loadDialog.getByRole('button',{name:/名前を変更|を削除/})).toHaveCount(0);
  await page.getByRole('button',{name:'夜勤を読み込む'}).click();
  await expect(page.getByRole('status')).toHaveText('「夜勤」を読み込みました');await expect(page.locator('.time-row .entry-title')).toHaveText(['夜の作業','終了']);await expect(page.locator('.elapsed-content')).toHaveText('深夜作業（2時間30分）');
  await page.getByRole('button',{name:'23:00を修正'}).click();await page.getByLabel('時刻',{exact:true}).fill('22:00');await page.getByRole('button',{name:'決定',exact:true}).click();
  await presetMenu(page,'プリセット読み込み');await page.getByRole('button',{name:'夜勤を読み込む'}).click();
  await expect(page.getByRole('dialog')).toContainText('この日にはすでに予定があります');await page.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(page.getByRole('button',{name:'夜勤を読み込む'})).toBeVisible();await page.getByRole('button',{name:'閉じる',exact:true}).click();await expect(page.locator('.entry-time')).toHaveText(['22:00','翌01:30']);
  await presetMenu(page,'プリセット読み込み');await page.getByRole('button',{name:'夜勤を読み込む'}).click();await page.getByRole('button',{name:'追加',exact:true}).click();
  await expect(page.getByRole('status')).toHaveText('1件追加しました。1件は同じ時刻があるため飛ばしました');await expect(page.locator('.entry-time')).toHaveText(['22:00','23:00','翌01:30']);
  await presetMenu(page,'プリセット読み込み');await page.getByRole('button',{name:'夜勤を読み込む'}).click();await page.getByRole('button',{name:'上書き',exact:true}).click();
  await expect(page.locator('.entry-time')).toHaveText(['23:00','翌01:30']);const day7=(await stored(page)).days['2026-11-07'];expect(day7.title).toBe('');expect(new Set(day7.entries.map(e=>e.id)).size).toBe(2);
  for(const width of [320,390,412]){await page.setViewportSize({width,height:740});await presetMenu(page,'プリセット読み込み');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const box=await page.getByRole('dialog').locator('section').boundingBox();expect(box!.x+box!.width).toBeLessThanOrEqual(width);await page.getByRole('button',{name:'閉じる',exact:true}).click();}
  await page.reload();saved=await stored(page);expect(saved.presets!.map(p=>p.name)).toEqual(['夜勤']);await day(page,'2026-11-08');await presetMenu(page,'プリセット読み込み');await expect(page.getByRole('button',{name:'夜勤を読み込む'})).toBeVisible();
});
// 2件のプリセットを持つデータ（夜勤：23:00 夜の作業 →(深夜作業)→ 翌01:30 終了／休日：09:00 起床 のみ）。
const presetData=()=>{const data=fixture();data.presets=[{id:'p1',name:'夜勤',entries:[{time:'23:00',nextDay:false,freeTitle:'夜の',titleId:'title-2',elapsedTitle:'深夜作業'},{time:'01:30',nextDay:true,freeTitle:'終了',titleId:null,elapsedTitle:''}]},{id:'p2',name:'休日',entries:[{time:'09:00',nextDay:false,freeTitle:'',titleId:'title-0',elapsedTitle:''}]}];return data;};
test('プリセット管理（一覧）は日別画面以外のメニューと「プリセットの編集」から開き、名前の変更・削除ができ、0件なら「プリセットがありません」',async({page})=>{
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await page.getByRole('button',{name:'プリセット管理',exact:true}).click();
  await expect(page.locator('h1')).toHaveText('プリセット管理');await expect(page.locator('.manager')).toContainText('プリセットがありません');await expect(page.getByRole('button',{name:/追加/})).toHaveCount(0);
  await page.getByRole('button',{name:'管理画面を閉じる'}).click();await expect(page.getByRole('region',{name:'月間カレンダー'})).toBeVisible();
  const data=presetData();await stored(page,data);await page.reload();
  await openList(page);await manage(page,'プリセット管理');await expect(page.locator('h1')).toHaveText('プリセット管理');
  await expect(page.locator('.preset-manage-row .option-row')).toHaveText(['夜勤','休日']);
  for(const width of [320,390,412]){await page.setViewportSize({width,height:740});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.getByRole('button',{name:'休日の名前を変更'}).click();await page.getByLabel('名前',{exact:true}).fill('夜勤');await page.getByRole('button',{name:'保存',exact:true}).click();await expect(page.getByRole('alert')).toContainText('同じ名前');
  await page.getByLabel('名前',{exact:true}).fill('週末');await page.getByRole('button',{name:'保存',exact:true}).click();await expect(page.locator('dialog[open]')).toHaveCount(0);await expect(page.locator('.preset-manage-row .option-row')).toHaveText(['夜勤','週末']);
  await page.getByRole('button',{name:'夜勤を削除'}).click();await expect(page.getByRole('dialog',{name:'プリセットを削除'})).toContainText('「夜勤」を削除しますか？');await page.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(page.locator('.preset-manage-row')).toHaveCount(2);
  await page.getByRole('button',{name:'夜勤を削除'}).click();await page.getByRole('dialog').getByRole('button',{name:'削除',exact:true}).click();await expect(page.locator('.preset-manage-row .option-row')).toHaveText(['週末']);
  expect((await stored(page)).presets!.map(p=>[p.id,p.name])).toEqual([['p2','週末']]);
  await page.getByRole('button',{name:'管理画面を閉じる'}).click();await expect(page.locator('h1')).toHaveText('予定一覧');
  await page.getByRole('button',{name:'カレンダーに戻る'}).click();await day(page);await presetMenu(page,'プリセットの編集');await expect(page.locator('h1')).toHaveText('プリセット管理');await page.getByRole('button',{name:'管理画面を閉じる'}).click();await expect(page.locator('h1')).toHaveText('11月6日');
});
test('プリセット編集画面は日別画面と同じ部品で時刻・タイトル・経過時間を編集してすぐ保存し、最後の時刻は削除できず、読み込み済みの日は変わらない',async({page})=>{
  const data=presetData();data.days['2026-11-07']={title:'',memo:'',entries:[{id:'loaded',time:'09:00',nextDay:false,freeTitle:'',titleId:'title-0',elapsedTitle:''}]};await stored(page,data);await page.reload();
  await manage(page,'プリセット管理');await page.getByRole('button',{name:'夜勤を編集'}).click();
  await expect(page.locator('h1')).toHaveText('夜勤');await expect(page.locator('.entry-time')).toHaveText(['23:00','翌01:30']);await expect(page.locator('.time-row .entry-title')).toHaveText(['夜の作業','終了']);await expect(page.locator('.elapsed-content')).toHaveText('深夜作業（2時間30分）');
  await expect(page.getByLabel('日付タイトル')).toHaveCount(0);await expect(page.getByLabel('メモ',{exact:true})).toHaveCount(0);await expect(page.getByLabel('現在の予定')).toHaveCount(0);await expect(page.getByRole('group',{name:'画像'})).toHaveCount(0);
  await page.getByRole('button',{name:'メニュー',exact:true}).click();expect(await menuItems(page)).toEqual(['名前の変更','このプリセットを削除','更新履歴']);expect(await page.getByRole('button',{name:'このプリセットを削除'}).evaluate(el=>getComputedStyle(el).color)).toBe('rgb(239, 123, 114)');await page.getByRole('button',{name:'閉じる',exact:true}).click();
  const preset=async()=>(await stored(page)).presets!.find(p=>p.id==='p1')!;
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await expect(page.getByRole('dialog',{name:'新規時刻入力'})).toBeVisible();await expect(page.getByRole('button',{name:'画像追加'})).toHaveCount(0);
  await page.getByLabel('時刻',{exact:true}).fill('23:00');await page.getByLabel('自由入力タイトル').fill('重複');await page.getByRole('button',{name:'決定',exact:true}).click();await expect(page.getByRole('alert')).toContainText('同じ時刻');
  await page.getByLabel('時刻',{exact:true}).fill('00:30');await page.getByRole('checkbox',{name:'翌日'}).check();await page.getByLabel('自由入力タイトル').fill('休憩');await page.getByRole('button',{name:'決定',exact:true}).click();await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.entry-time')).toHaveText(['23:00','翌00:30','翌01:30']);await expect(page.locator('.elapsed-content')).toHaveText(['深夜作業（1時間30分）','（1時間）']);
  expect((await preset()).entries.map(e=>[e.time,e.nextDay,e.freeTitle,e.elapsedTitle])).toEqual([['23:00',false,'夜の','深夜作業'],['01:30',true,'終了',''],['00:30',true,'休憩','']]);
  await page.locator('.elapsed-content').nth(1).click();await page.getByLabel('経過時間タイトル').fill('移動');await page.getByLabel('経過時間タイトル').press('Enter');await expect(page.locator('.elapsed-content').nth(1)).toHaveText('移動（1時間）');
  await expect.poll(async()=>(await preset()).entries.find(e=>e.time==='00:30')!.elapsedTitle).toBe('移動');
  await page.getByRole('button',{name:'翌01:30を修正'}).click();await page.getByLabel('時刻',{exact:true}).fill('02:00');await page.getByRole('button',{name:'決定',exact:true}).click();await expect(page.locator('.entry-time')).toHaveText(['23:00','翌00:30','翌02:00']);
  await page.getByRole('button',{name:'翌00:30を修正'}).click();await page.getByRole('button',{name:'削除',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('経過時間タイトル「移動」も削除されます');await page.getByRole('dialog').getByRole('button',{name:'削除',exact:true}).click();
  await expect(page.locator('.entry-time')).toHaveText(['23:00','翌02:00']);await expect(page.locator('.elapsed-content')).toHaveText('深夜作業（3時間）');
  await page.getByRole('button',{name:'23:00を修正'}).click();await page.getByRole('button',{name:'削除',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'削除',exact:true}).click();await expect(page.locator('.entry-time')).toHaveText(['翌02:00']);
  await page.getByRole('button',{name:'翌02:00を修正'}).click();await page.getByRole('button',{name:'削除',exact:true}).click();await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('最後の時刻は削除できません。プリセットごと削除してください。');await expect(page.getByRole('dialog',{name:'時刻の修正'})).toBeVisible();
  await page.getByRole('button',{name:'キャンセル',exact:true}).click();expect((await preset()).entries.map(e=>e.time)).toEqual(['02:00']);
  await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;let fail=true;IDBObjectStore.prototype.put=function(value,key){if(fail&&key==='data'){fail=false;throw new DOMException('Full','QuotaExceededError');}return original.call(this,value,key);};});
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await page.getByLabel('時刻',{exact:true}).fill('22:00');await page.getByLabel('自由入力タイトル').fill('失敗');await page.getByRole('button',{name:'決定',exact:true}).click();await expect(page.getByRole('dialog').getByRole('alert')).toContainText('容量');await expect(page.getByRole('dialog',{name:'新規時刻入力'})).toBeVisible();await page.getByRole('button',{name:'キャンセル',exact:true}).click();
  await expect(page.locator('.entry-time')).toHaveText(['翌02:00']);expect((await preset()).entries.map(e=>e.time)).toEqual(['02:00']);
  for(const width of [320,390,412]){await page.setViewportSize({width,height:740});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await page.getByRole('button',{name:'名前の変更',exact:true}).click();await page.getByLabel('名前',{exact:true}).fill('夜勤B');await page.getByRole('button',{name:'保存',exact:true}).click();await expect(page.locator('h1')).toHaveText('夜勤B');
  await page.getByRole('button',{name:'プリセット管理に戻る'}).click();await expect(page.locator('h1')).toHaveText('プリセット管理');await expect(page.locator('.preset-manage-row .option-row')).toHaveText(['夜勤B','休日']);
  await page.getByRole('button',{name:'休日を編集'}).click();await expect(page.locator('h1')).toHaveText('休日');await page.getByRole('button',{name:'メニュー',exact:true}).click();await page.getByRole('button',{name:'このプリセットを削除',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'プリセットを削除'})).toContainText('「休日」を削除しますか？');await page.getByRole('dialog').getByRole('button',{name:'削除',exact:true}).click();
  await expect(page.locator('h1')).toHaveText('プリセット管理');await expect(page.locator('.preset-manage-row .option-row')).toHaveText(['夜勤B']);
  const after=await stored(page);expect(after.days).toEqual(data.days);expect(after.presets!.map(p=>p.name)).toEqual(['夜勤B']);
  await page.reload();await manage(page,'プリセット管理');await page.getByRole('button',{name:'夜勤Bを編集'}).click();await expect(page.locator('.entry-time')).toHaveText(['翌02:00']);
});test('毎秒の更新をせず、日付の変わり目で今日の色付けを移し、今日の日別画面では分の切り替わりで▶を進める。「今月」は今月以外のときだけ',async({page})=>{
  await page.addInitScript(()=>{(window as any).__intervals=0;const original=window.setInterval;window.setInterval=((...args:any[])=>{(window as any).__intervals++;return (original as any)(...args);}) as any;});
  await page.reload();await expect(page.getByRole('region',{name:'月間カレンダー'})).toBeVisible();await page.clock.runFor(5000);expect(await page.evaluate(()=>(window as any).__intervals)).toBe(0);
  await expect(page.getByRole('button',{name:'今月',exact:true})).toHaveCount(0);await swipe(page,-120);await expect(page.getByRole('button',{name:'今月',exact:true})).toBeVisible();await swipe(page,120);await expect(page.getByRole('button',{name:'今月',exact:true})).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2026-11-06T23:59:50+09:00'));await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('.calendar-day.is-today')).toHaveAttribute('aria-label',/^2026-11-06/);await page.clock.runFor(15000);await expect(page.locator('.calendar-day.is-today')).toHaveAttribute('aria-label',/^2026-11-07/);
  await day(page,'2026-11-07');await add(page,'00:00','開始');await add(page,'00:02','次');await page.clock.setSystemTime(new Date('2026-11-07T00:01:50+09:00'));await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByLabel('現在の予定').locator('..')).toHaveClass(/elapsed-row/);await page.clock.runFor(15000);await expect(page.getByLabel('現在の予定').locator('..')).toHaveClass(/time-row/);await expect(page.getByLabel('現在の予定').locator('..')).toHaveAttribute('data-entry-id',(await stored(page)).days['2026-11-07'].entries.find(e=>e.time==='00:02')!.id);
});const lines=(n:number)=>Array.from({length:n},(_,i)=>`行${i+1}`).join('\n');
const memoBox=(page:Page)=>page.getByRole('textbox',{name:'全体メモ',exact:true});
test('全体メモは画面の下端まで広がり、長文は行数に合わせて伸びて画面全体がスクロールし、短くすると下端まで縮む（320/390/412px）',async({page})=>{
  const memo=memoBox(page);
  for(const width of [320,390,412]){
    await page.setViewportSize({width,height:740});await memo.fill('');
    const empty=await memo.evaluate(el=>({bottom:Math.round(el.getBoundingClientRect().bottom),inner:innerHeight,doc:document.documentElement.scrollHeight,overflow:getComputedStyle(el).overflowY,hscroll:document.documentElement.scrollWidth>innerWidth}));
    expect(empty.bottom).toBe(empty.doc);expect(empty.doc).toBeGreaterThanOrEqual(740);expect(empty.doc).toBeLessThan(760);expect(empty).toMatchObject({overflow:'hidden',hscroll:false});
    const box=(await memo.boundingBox())!;await page.mouse.click(box.x+box.width/2,box.y+box.height-30);await expect(memo).toBeFocused();await page.keyboard.type('a');await expect(memo).toHaveValue('a');await page.locator('.month-navigation h2').click();
    await memo.fill(lines(60));
    const long=await memo.evaluate(el=>({inner:el.scrollHeight<=el.clientHeight,doc:document.documentElement.scrollHeight,height:el.getBoundingClientRect().height,hscroll:document.documentElement.scrollWidth>innerWidth}));
    expect(long.inner).toBe(true);expect(long.doc).toBeGreaterThan(740+800);expect(long.hscroll).toBe(false);
    await memo.fill('短い');expect(await memo.evaluate(el=>[Math.round(el.getBoundingClientRect().bottom+scrollY),document.documentElement.scrollHeight])).toEqual([empty.doc,empty.doc]);
  }
});
test('長文の全体メモでは、カレンダーの上の縦スワイプでも画面全体がスクロールし、月は切り替わらず日付も開かない。横スワイプ・タップは今までどおり',async({page})=>{
  await memoBox(page).fill(lines(60));await page.locator('.month-navigation h2').click();await page.evaluate(()=>scrollTo(0,0));
  await swipe(page,0,-220);await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(100);await monthIs(page,2026,11);await expect(page.getByRole('region',{name:'日別予定'})).toHaveCount(0);
  const y=await page.evaluate(()=>scrollY),gridTop=await page.locator('.calendar-grid').evaluate(el=>el.getBoundingClientRect().top);expect(gridTop).toBeLessThan(160);
  await page.evaluate(()=>scrollTo(0,60));await swipe(page,-120);await monthIs(page,2026,12);expect(await page.evaluate(()=>scrollY)).toBe(60);
  await page.keyboard.press('ArrowLeft');await monthIs(page,2026,11);expect(await page.evaluate(()=>scrollY)).toBe(60);
  await page.keyboard.press('ArrowRight');await page.getByRole('button',{name:'今月',exact:true}).dispatchEvent('click');await monthIs(page,2026,11);expect(await page.evaluate(()=>scrollY)).toBe(60);
  await page.getByRole('button',{name:/^2026-11-12/}).tap();await expect(page.getByRole('region',{name:'日別予定'})).toBeVisible();expect(y).toBeGreaterThan(0);
});
test('日付・予定一覧・管理画面から戻るとカレンダーのスクロール位置を復元し、移った先は上から表示する',async({page})=>{
  await memoBox(page).fill(lines(60));await page.locator('.month-navigation h2').click();await page.evaluate(()=>scrollTo(0,300));await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(300);
  await day(page,'2026-11-30');await expect(page.locator('h1')).toHaveText('11月30日');expect(await page.evaluate(()=>scrollY)).toBe(0);await page.getByRole('button',{name:'カレンダーに戻る'}).click();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(300);
  await openList(page);await expect(page.locator('h1')).toHaveText('予定一覧');await page.getByRole('button',{name:'カレンダーに戻る'}).click();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(300);
  await page.getByRole('button',{name:'メニュー',exact:true}).dispatchEvent('click');await page.getByRole('button',{name:'閉じる',exact:true}).click();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(300);
  await page.getByRole('button',{name:'メニュー',exact:true}).dispatchEvent('click');await page.getByRole('button',{name:'予定タイトル一覧',exact:true}).click();expect(await page.evaluate(()=>scrollY)).toBe(0);await page.getByRole('button',{name:'管理画面を閉じる'}).click();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(300);
});
test('全体メモの入力中の行が見える位置まで画面をスクロールし、画面の高さが変わってもメモ欄の高さは変えない',async({page})=>{
  const memo=memoBox(page);await memo.fill(lines(60));await page.locator('.month-navigation h2').click();await page.evaluate(()=>scrollTo(0,0));
  await memo.evaluate(el=>{const t=el as HTMLTextAreaElement;t.focus({preventScroll:true});t.setSelectionRange(t.value.length,t.value.length);t.dispatchEvent(new Event('select'));});
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(500);
  const caretVisible=()=>memo.evaluate(el=>{const t=el as HTMLTextAreaElement,lh=parseFloat(getComputedStyle(t).lineHeight),rect=t.getBoundingClientRect();const lineBottom=rect.top+10+lh*t.value.split('\n').length;return lineBottom<=innerHeight+2&&lineBottom>0;});
  expect(await caretVisible()).toBe(true);
  await page.keyboard.press('Enter');await page.keyboard.type('追加した行');await expect.poll(caretVisible).toBe(true);
  const height=await memo.evaluate(el=>el.getBoundingClientRect().height);await page.setViewportSize({width:320,height:420});await page.waitForTimeout(100);expect(await memo.evaluate(el=>el.getBoundingClientRect().height)).toBe(height);
});// 日別画面でのタッチの横スワイプ（startX・startY を省くとタイムラインの中央から）。
async function daySwipe(page:Page,dx:number,dy=0,startX?:number,startY?:number){
  const box=(await page.locator('.schedule-area').boundingBox())!,x=startX??box.x+box.width/2,y=startY??box.y+Math.min(box.height/2,60),session=await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=6;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/6,y:y+dy*i/6}]});
  for(let i=0;i<3;i++){await page.waitForTimeout(40);await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy}]});}
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await session.detach();
}
test('日別画面の横スワイプと← →キーで前日・翌日へ移り、縦・短い動き・画面端・入力欄の上・入力中・カード表示中は移らない。スワイプ後のタップは時刻を開かない',async({page})=>{
  const data=fixture();data.days['2026-11-07']={title:'翌日の予定',memo:'',entries:[]};await stored(page,data);await page.reload();await day(page);
  const title=page.locator('h1');await expect(title).toHaveText('11月6日');
  await daySwipe(page,-120);await expect(title).toHaveText('11月7日');await expect(page.getByLabel('日付タイトル')).toHaveValue('翌日の予定');await expect(page.locator('.day-detail')).toHaveClass(/slide-next/);
  await daySwipe(page,120);await expect(title).toHaveText('11月6日');await expect(page.locator('.day-detail')).toHaveClass(/slide-prev/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await daySwipe(page,0,-160);await daySwipe(page,60,120);await daySwipe(page,-40);await expect(title).toHaveText('11月6日');
  await daySwipe(page,120,0,12);await daySwipe(page,-120,0,308);await expect(title).toHaveText('11月6日');
  const memoBox=(await page.getByLabel('メモ',{exact:true}).boundingBox())!;await daySwipe(page,-120,0,memoBox.x+memoBox.width/2,memoBox.y+20);await expect(title).toHaveText('11月6日');
  const titleBox=(await page.getByLabel('日付タイトル').boundingBox())!;await daySwipe(page,-120,0,titleBox.x+titleBox.width/2,titleBox.y+titleBox.height/2);await expect(title).toHaveText('11月6日');
  // キーボード表示中（見えている高さが大きく減っている）はスワイプで移らず、入力欄にフォーカスがあるあいだは ← → キーでも移らない。
  await page.getByLabel('メモ',{exact:true}).focus();await page.evaluate(()=>{Object.defineProperty(window.visualViewport!,'height',{configurable:true,get:()=>innerHeight-300});});
  await daySwipe(page,-120);await page.keyboard.press('ArrowRight');await expect(title).toHaveText('11月6日');await page.evaluate(()=>{delete (window.visualViewport as any).height;});
  await page.getByLabel('メモ',{exact:true}).fill('移る前に保存するメモ');await page.locator('.day-detail').evaluate(()=>(document.activeElement as HTMLElement).blur());
  await daySwipe(page,-120);await expect(title).toHaveText('11月7日');expect((await stored(page)).days[today].memo).toBe('移る前に保存するメモ');
  await page.keyboard.press('ArrowLeft');await expect(title).toHaveText('11月6日');await page.keyboard.press('ArrowRight');await expect(title).toHaveText('11月7日');await page.keyboard.press('ArrowLeft');
  await page.getByRole('button',{name:'時刻を追加',exact:true}).click();await page.keyboard.press('ArrowRight');await daySwipe(page,-120,0,30,700).catch(()=>{});await expect(title).toHaveText('11月6日');await page.getByRole('button',{name:'キャンセル',exact:true}).click();
  await page.getByRole('button',{name:'メニュー',exact:true}).click();await page.keyboard.press('ArrowRight');await page.getByRole('button',{name:'閉じる',exact:true}).click();await expect(title).toHaveText('11月6日');
  const timeBox=(await page.getByRole('button',{name:'23:00を修正'}).boundingBox())!;await daySwipe(page,-120,0,timeBox.x+timeBox.width/2,timeBox.y+timeBox.height/2);await expect(title).toHaveText('11月7日');await expect(page.getByRole('dialog')).toHaveCount(0);
  await daySwipe(page,120);await page.getByRole('button',{name:'23:00を修正'}).tap();await expect(page.getByRole('dialog',{name:'時刻の修正'})).toBeVisible();await page.getByRole('button',{name:'キャンセル',exact:true}).click();
  for(const width of [320,390,412]){await page.setViewportSize({width,height:740});await daySwipe(page,-120);await expect(title).toHaveText('11月7日');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await daySwipe(page,120);await expect(title).toHaveText('11月6日');}
  await page.emulateMedia({reducedMotion:'reduce'});await page.keyboard.press('ArrowRight');await expect(title).toHaveText('11月7日');expect(await page.locator('.day-detail').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
});
test('日付を移ってから戻るボタンを押すと元の画面へ戻る（カレンダーは最後の日の月、予定一覧は元のスクロール位置）。プリセット編集画面では横スワイプで移らない',async({page})=>{
  const data=fixture();data.presets=[{id:'p1',name:'夜勤',entries:[{time:'23:00',nextDay:false,freeTitle:'夜',titleId:null,elapsedTitle:''}]}];await stored(page,data);await page.reload();
  await day(page,'2026-11-29');for(let i=0;i<3;i++)await page.keyboard.press('ArrowRight');await expect(page.locator('h1')).toHaveText('12月2日');
  await page.getByRole('button',{name:'カレンダーに戻る'}).click();await expect(page.locator('.year-label')).toHaveText('2026');await expect(page.locator('.month-navigation h2')).toHaveText('12月');
  await page.getByRole('button',{name:'今月',exact:true}).click();await openList(page);
  const scroll=page.locator('.date-scroll');const before=await scroll.evaluate(el=>el.scrollTop);
  await page.locator(`[data-date="${today}"] button`).click();await expect(page.locator('h1')).toHaveText('11月6日');
  await daySwipe(page,-120);await daySwipe(page,-120);await expect(page.locator('h1')).toHaveText('11月8日');
  await page.getByRole('button',{name:'予定一覧に戻る'}).click();await expect(page.locator('h1')).toHaveText('予定一覧');await expect.poll(()=>scroll.evaluate(el=>el.scrollTop)).toBe(before);
  await page.getByRole('button',{name:'カレンダーに戻る'}).click();await manage(page,'プリセット管理');await page.getByRole('button',{name:'夜勤を編集'}).click();await expect(page.locator('h1')).toHaveText('夜勤');
  await daySwipe(page,-120);await daySwipe(page,120);await page.keyboard.press('ArrowRight');await expect(page.locator('h1')).toHaveText('夜勤');expect(await page.locator('.preset-detail').evaluate(el=>el.className)).not.toMatch(/slide/);
});test('「前月」ボタンはどの月でも1か月前へ。右スワイプ・← キー・右方向ドラッグは今月なら予定一覧を開き（右へ流れる）、それ以外は前月。予定一覧の戻るで今月へ',async({page})=>{
  const prev=page.getByRole('button',{name:'前月',exact:true}),listTitle=page.locator('h1');
  await prev.click();await monthIs(page,2026,10);await expect(page.locator('.calendar-grid')).toHaveClass(/slide-prev/);await prev.click();await monthIs(page,2026,9);
  await swipe(page,120);await monthIs(page,2026,8);await page.keyboard.press('ArrowLeft');await monthIs(page,2026,7);
  await page.getByRole('button',{name:'今月',exact:true}).click();await monthIs(page,2026,11);
  await swipe(page,-120);await swipe(page,-120);await monthIs(page,2027,1);await swipe(page,120);await monthIs(page,2026,12);await swipe(page,120);await monthIs(page,2026,11);
  await expect(page.getByRole('region',{name:'予定一覧'})).toHaveCount(0);
  await swipe(page,120);await expect(listTitle).toHaveText('予定一覧');await expect(page.locator('.app-shell')).toHaveClass(/slide-prev/);
  expect(await page.locator('.date-scroll').evaluate(el=>el.querySelector('.ten-day-row.is-today')!.getBoundingClientRect().top-el.getBoundingClientRect().top)).toBeLessThan(2);
  await page.getByRole('button',{name:'カレンダーに戻る'}).click();await monthIs(page,2026,11);await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('ArrowLeft');await expect(listTitle).toHaveText('予定一覧');await page.getByRole('button',{name:'カレンダーに戻る'}).click();
  const box=(await page.locator('.calendar-grid').boundingBox())!,y=box.y+box.height/2;
  await page.mouse.move(box.x+40,y);await page.mouse.down();await page.mouse.move(box.x+box.width-40,y,{steps:8});await page.mouse.up();await expect(listTitle).toHaveText('予定一覧');await page.getByRole('button',{name:'カレンダーに戻る'}).click();
  await prev.click();await page.mouse.move(box.x+40,y);await page.mouse.down();await page.mouse.move(box.x+box.width-40,y,{steps:8});await page.mouse.up();await monthIs(page,2026,9);await expect(page.locator('h1')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');await monthIs(page,2026,11);
  await swipe(page,120,0,12);await swipe(page,0,160);await swipe(page,40);await monthIs(page,2026,11);await expect(page.locator('h1')).toHaveCount(0);
  await swipe(page,120);await expect(listTitle).toHaveText('予定一覧');await expect(page.getByRole('region',{name:'日別予定'})).toHaveCount(0);await page.getByRole('button',{name:'カレンダーに戻る'}).click();
  for(const width of [320,390,412]){
    await page.setViewportSize({width,height:740});await prev.click();
    const layout=await page.evaluate(()=>{const label=document.querySelector('.month-navigation>div:first-child')!.getBoundingClientRect(),buttons=[...document.querySelectorAll('.month-controls button')].map(b=>b.getBoundingClientRect());return{overlap:label.right>buttons[0].left,inside:buttons.every(b=>b.right<=innerWidth),row:new Set(buttons.map(b=>Math.round(b.top+b.height/2))).size,scroll:document.documentElement.scrollWidth<=innerWidth};});
    expect(layout).toEqual({overlap:false,inside:true,row:1,scroll:true});await page.getByRole('button',{name:'今月',exact:true}).click();
  }
  await page.emulateMedia({reducedMotion:'reduce'});await page.keyboard.press('ArrowLeft');await expect(listTitle).toHaveText('予定一覧');expect(await page.locator('.app-shell').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');await expect(page.locator('.app-shell')).not.toHaveClass(/slide-prev/);
});test('予定がない日も、メモ欄より下の空白で横スワイプして移れる。スワイプ範囲は画面の下端まで（320/390/412px）',async({page})=>{
  await day(page,'2026-11-20');const title=page.locator('h1');await expect(page.locator('.time-row')).toHaveCount(0);
  for(const width of [320,390,412]){
    await page.setViewportSize({width,height:740});
    const area=await page.locator('.day-swipe').evaluate(el=>{const r=el.getBoundingClientRect(),memo=document.querySelector('.day-memo')!.getBoundingClientRect();return{bottom:Math.round(r.bottom+scrollY),doc:document.documentElement.scrollHeight,inner:innerHeight,belowMemo:r.bottom-memo.bottom};});
    expect(area.bottom).toBe(area.doc);expect(area.doc).toBeGreaterThanOrEqual(area.inner);expect(area.belowMemo).toBeGreaterThan(200);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await daySwipe(page,-120,0,width/2,680);await expect(title).toHaveText('11月21日');
    await daySwipe(page,120,0,width/2,680);await expect(title).toHaveText('11月20日');
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('日付タイトルに入力したあと、キーボードを閉じてフォーカスが残っていても入力欄以外からスワイプで移れ、入力内容は保存される。キーボード表示中は移らない',async({page})=>{
  await day(page,'2026-11-20');const title=page.locator('h1'),dayTitle=page.getByLabel('日付タイトル');
  await dayTitle.fill('入力したタイトル');await expect(dayTitle).toBeFocused();
  // キーボードが出ている状態（見えている高さが大きく減っている）では、入力欄以外から始めても移らない。
  await page.evaluate(()=>{Object.defineProperty(window.visualViewport!,'height',{configurable:true,get:()=>innerHeight-300});});
  await daySwipe(page,-120,0,160,680);await expect(title).toHaveText('11月20日');await expect(dayTitle).toBeFocused();
  // ← → キーは、キーボードを閉じていてもフォーカスがあるあいだは今までどおり無効。
  await page.evaluate(()=>{delete (window.visualViewport as any).height;});
  await page.keyboard.press('ArrowRight');await expect(title).toHaveText('11月20日');
  // キーボードを閉じた状態（フォーカスは残ったまま）：入力欄の上から始めた操作は除外し、それ以外からは移れる。
  const box=(await dayTitle.boundingBox())!;await daySwipe(page,-120,0,box.x+box.width/2,box.y+box.height/2);await expect(title).toHaveText('11月20日');
  await daySwipe(page,-120,0,160,680);await expect(title).toHaveText('11月21日');await expect(dayTitle).not.toBeFocused();
  expect((await stored(page)).days['2026-11-20'].title).toBe('入力したタイトル');
  await page.getByLabel('メモ',{exact:true}).fill('メモの途中');await expect(page.getByLabel('メモ',{exact:true})).toBeFocused();
  await daySwipe(page,120,0,160,680);await expect(title).toHaveText('11月20日');await expect(dayTitle).toHaveValue('入力したタイトル');
  expect((await stored(page)).days['2026-11-21'].memo).toBe('メモの途中');
});
test('更新履歴：どの画面のメニューでも一番下にあり、古い順で一番下（最新）から表示し、戻ると元の画面に戻る。保存データは変えない',async({page})=>{
  const data=presetData();data.featureMemo=lines(60);await stored(page,data);await page.reload();
  const title=page.locator('h1'),screen=page.getByRole('region',{name:'更新履歴',exact:true}),close=page.getByRole('button',{name:'更新履歴を閉じる'});
  // メニューの一番下から開き、ヘッダーと、一番下が見えていることを確かめる。
  const openHistory=async()=>{await page.getByRole('button',{name:'メニュー',exact:true}).dispatchEvent('click');expect((await menuItems(page)).at(-1)).toBe('更新履歴');await page.getByRole('button',{name:'更新履歴',exact:true}).click();await expect(title).toHaveText('更新履歴');await expect(screen).toBeVisible();await expect(page.locator('dialog[open]')).toHaveCount(0);await expect(screen.locator('li').last()).toBeInViewport();expect(await page.evaluate(()=>Math.ceil(scrollY+innerHeight)>=document.documentElement.scrollHeight)).toBe(true);};
  // カレンダー（スクロール位置も戻す）
  await page.evaluate(()=>scrollTo(0,300));await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(300);
  await openHistory();
  await expect(screen.locator('h2')).toHaveText(CHANGELOG.map(d=>d.date));await expect(screen.locator('li')).toHaveText(CHANGELOG.flatMap(d=>d.items));
  expect(await screen.locator('li').first().evaluate(el=>getComputedStyle(el,'::before').content)).toBe('"・"');
  await expect(screen.locator('input,textarea,button')).toHaveCount(0);
  for(const width of [320,390,412]){await page.setViewportSize({width,height:740});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(await screen.locator('li').evaluateAll(list=>list.every(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth))).toBe(true);}
  await page.setViewportSize({width:320,height:740});
  await close.click();await expect(page.getByRole('region',{name:'月間カレンダー'})).toBeVisible();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(300);
  // 予定一覧・日別画面（← → キーでは日付が移らない）
  await openList(page);await openHistory();await close.click();await expect(title).toHaveText('予定一覧');await page.getByRole('button',{name:'カレンダーに戻る'}).click();
  await day(page);await openHistory();await page.keyboard.press('ArrowRight');await expect(title).toHaveText('更新履歴');await close.click();await expect(title).toHaveText('11月6日');
  // 管理画面とプリセット編集画面
  await manage(page,'予定タイトル一覧');await openHistory();await close.click();await expect(title).toHaveText('予定タイトル一覧');await page.getByRole('button',{name:'管理画面を閉じる'}).click();await page.getByRole('button',{name:'カレンダーに戻る'}).click();
  await manage(page,'データ管理');await openHistory();await close.click();await expect(title).toHaveText('データ管理');
  await manage(page,'プリセット管理');await page.getByRole('button',{name:'夜勤を編集'}).click();await openHistory();await close.click();await expect(title).toHaveText('夜勤');await expect(page.locator('.entry-time')).toHaveText(['23:00','翌01:30']);
  // 更新履歴のメニューからほかの管理画面へ移れ、上から表示する
  await openHistory();await page.getByRole('button',{name:'メニュー',exact:true}).dispatchEvent('click');expect(await menuItems(page)).toEqual(['予定タイトル一覧','プリセット管理','データ管理','更新履歴']);
  await page.getByRole('button',{name:'プリセット管理',exact:true}).click();await expect(title).toHaveText('プリセット管理');await expect(page.locator('.preset-manage-row')).toHaveCount(2);expect(await page.evaluate(()=>scrollY)).toBe(0);
  expect(await stored(page)).toEqual(data);
});
