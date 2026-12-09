import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { initialData, saveEntry, setDay } from './model';
import { addImage, listImages, loadData, openAppDatabase, openDatabase, persistData, replaceData, setImageOrder, setImageTitle, sortImages } from './storage';
const databases: IDBDatabase[]=[];
const open=async()=>{const db=await openDatabase(crypto.randomUUID());databases.push(db);return db;};
afterEach(()=>{databases.splice(0).forEach(db=>db.close());vi.unstubAllGlobals();localStorage.clear();});
it('新規データと全項目を再接続して保存・復元する',async()=>{
  const db=await open(); expect(await loadData(db)).toEqual(initialData());
  const data=setDay(saveEntry(initialData(),'2026-11-06',{id:'a',time:'01:00',nextDay:true,freeTitle:'朝の',titleId:'title-1',elapsedTitle:'準備'}),'2026-11-06',{title:'通常日',memo:'日本語\n  空白'});
  data.titles.reverse();await persistData(db,data);const name=db.name;db.close();const again=await openDatabase(name);databases.push(again);expect(await loadData(again)).toEqual(data);
});
it('インポートは検証後に一括置換し、保存データを読み直す',async()=>{
  const db=await open(),before=setDay(initialData(),'2026-11-06',{title:'以前'}),after=setDay(initialData(),'2026-11-07',{title:'置換'});
  await persistData(db,before);expect(await replaceData(db,after)).toEqual(after);expect(await loadData(db)).toEqual(after);
  await expect(replaceData(db,{...after,version:1} as any)).rejects.toThrow();expect(await loadData(db)).toEqual(after);
});
it('トランザクション途中の失敗では既存データを失わない',async()=>{
  const db=await open(),before=setDay(initialData(),'2026-11-06',{memo:'保持'});await persistData(db,before);
  const original=IDBObjectStore.prototype.put;let fail=true;
  const spy=vi.spyOn(IDBObjectStore.prototype,'put').mockImplementation(function(this:IDBObjectStore,value,key){if(fail&&key==='data'){fail=false;throw new DOMException('Full','QuotaExceededError');}return original.call(this,value,key);});
  await expect(replaceData(db,initialData())).rejects.toThrow();spy.mockRestore();expect(await loadData(db)).toEqual(before);
});
it('未完了のインポート回復情報から元のデータを復元する',async()=>{
  const db=await open(),before=setDay(initialData(),'2026-11-06',{title:'元の内容'});
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction('app','readwrite'),store=tx.objectStore('app');store.put({hadData:true,previous:before},'import-recovery');store.put(initialData(),'data');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});
  expect(await loadData(db)).toEqual(before);
});
it('旧データの保存領域を一切変更しない',async()=>{
  const old=await openDatabase('hibi-schedule');databases.push(old);
  await new Promise<void>(resolve=>{const tx=old.transaction('app','readwrite');tx.objectStore('app').put({legacy:true},'data');tx.oncomplete=()=>resolve();});
  const current=await openAppDatabase({protocol:'file:',pathname:'/new.html'});if(!('mode'in current))databases.push(current);
  expect(await loadData(current)).toEqual(initialData());
  expect(await new Promise(resolve=>{const tx=old.transaction('app','readonly'),r=tx.objectStore('app').get('data');tx.oncomplete=()=>resolve(r.result);})).toEqual({legacy:true});
});
it('IndexedDB不可のfile/content/httpsではlocalStorageを使用する',async()=>{
  vi.stubGlobal('indexedDB',undefined);
  for(const protocol of ['file:','content:','https:']){const db=await openAppDatabase({protocol,pathname:'/app.html'});expect('mode'in db&&db.mode).toBe('local');await persistData(db,setDay(initialData(),'2026-11-06',{title:protocol}));expect((await loadData(db)).days['2026-11-06'].title).toBe(protocol);expect(await replaceData(db,initialData())).toEqual(initialData());}
});
it('代替保存の容量不足は既存データを保持し、両方不可なら保存不可',async()=>{
  vi.stubGlobal('indexedDB',undefined);const db=await openAppDatabase({protocol:'file:',pathname:'/app.html'});await persistData(db,initialData());
  const spy=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new DOMException('Full','QuotaExceededError');});await expect(replaceData(db,setDay(initialData(),'2026-11-06',{title:'失敗'}))).rejects.toThrow();spy.mockRestore();expect(await loadData(db)).toEqual(initialData());
  vi.stubGlobal('localStorage',undefined);const none=await openAppDatabase();expect('mode'in none&&none.mode).toBe('memory');await expect(persistData(none,initialData())).rejects.toThrow();
});
it('壊れた保存データを初期値で上書きしない',async()=>{
  vi.stubGlobal('indexedDB',undefined);const db=await openAppDatabase();if(!('mode'in db)||db.mode!=='local')throw Error();db.storage.setItem(db.key,'{bad');await expect(loadData(db)).rejects.toThrow();expect(db.storage.getItem(db.key)).toBe('{bad');
});
it('画像のタイトルと並び順を保存し、項目のない既存の画像はタイトル空欄・追加した順で扱い、予定データには影響しない',async()=>{
  const db=await open(),blob=new Blob(['x'],{type:'image/png'});
  // 既存の画像（title・order なし）を追加した順と違う順で保存しておく。
  await new Promise<void>(ok=>{const tx=db.transaction('app','readwrite'),s=tx.objectStore('app');s.put({id:'b',date:'2026-11-06',blob,createdAt:2},'image:2026-11-06:b');s.put({id:'a',date:'2026-11-06',blob,createdAt:1},'image:2026-11-06:a');tx.oncomplete=()=>ok();});
  await addImage(db,'2026-11-06',blob,'c',3);await addImage(db,'2026-11-07',blob,'other',0);
  expect((await listImages(db,'2026-11-06')).map(i=>[i.id,i.title,i.order])).toEqual([['a',undefined,undefined],['b',undefined,undefined],['c',undefined,undefined]]);
  await setImageTitle(db,'2026-11-06','b','  説明  ');expect((await listImages(db,'2026-11-06')).find(i=>i.id==='b')!.title).toBe('説明');
  await setImageTitle(db,'2026-11-06','b','   ');expect('title' in (await listImages(db,'2026-11-06')).find(i=>i.id==='b')!).toBe(false);
  await expect(setImageTitle(db,'2026-11-06','b','1行目\n2行目')).rejects.toThrow('1行');
  await setImageOrder(db,'2026-11-06',['c','a','b']);expect((await listImages(db,'2026-11-06')).map(i=>[i.id,i.order])).toEqual([['c',0],['a',1],['b',2]]);
  await addImage(db,'2026-11-06',blob,'d',0);expect((await listImages(db,'2026-11-06')).map(i=>i.id)).toEqual(['c','a','b','d']);
  await expect(setImageOrder(db,'2026-11-06',['c','a'])).rejects.toThrow('開き直して');expect((await listImages(db,'2026-11-06')).map(i=>i.id)).toEqual(['c','a','b','d']);
  expect((await listImages(db,'2026-11-07')).map(i=>[i.id,i.order])).toEqual([['other',undefined]]);
  expect(await loadData(db)).toEqual(initialData());
  expect(sortImages([{createdAt:5},{createdAt:1,order:3},{createdAt:9,order:0},{createdAt:2}])).toEqual([{createdAt:9,order:0},{createdAt:1,order:3},{createdAt:2},{createdAt:5}]);
});