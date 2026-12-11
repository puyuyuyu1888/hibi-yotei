import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { activeOptions, applyPreset, calendarDays, clearEntries, createId, findPreset, LAST_PRESET_ENTRY, presetViewEntries, removePreset, renamePreset, savePreset, setPresetEntries, upsertEntry, dateKey, displayTitle, emptyDay, orderOptions, parseDate, removeEntry, removeOption, saveEntry, saveOption, setDay, setElapsedTitle, type Data, type Entry, type Option, type Preset } from './model';
import { addImage, deleteImage, listImages, setImageOrder, setImageTitle, loadData, openAppDatabase, persistData, replaceData, type AppDatabase } from './storage';
import { Autosave, autosaveKey } from './autosave';
import { currentTimelineRow, formatElapsed, pointTime, timelineRows } from './timeline';
import { SortableList } from './SortableList';
import { OptionSelect } from './OptionSelect';
import { DataManager } from './DataManager';
import { Modal } from './Modal';
import { MemoField } from './MemoField';
import { TenDayList, type ListPosition } from './TenDayList';
import { buildAiReview, copyReviewText } from './aiCopy';
import { CHANGELOG } from './changelog';
const weekdays = ['月', '火', '水', '木', '金', '土', '日'];
function Icon({ name }: { name: 'back' | 'left' | 'right' | 'menu' | 'trash' | 'edit' }) {
  const paths = { back: 'm14 6-6 6 6 6M8 12h12', left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6', menu: 'M5 6h14M5 12h14M5 18h14', trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7', edit: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4' };
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
type EditorState = { mode: 'new' | 'edit'; entry: Entry };
function EntryEditor({ state, data, onSave, onCancel, onDelete, onAddImages, deleteBlocked }: {
  state: EditorState; data: Data; onSave: (entry: Entry, created: Option[]) => Promise<void>; onCancel: () => void; onDelete: () => Promise<void>;
  onAddImages?: (files: File[]) => Promise<void>;
  // 削除できないときの理由（プリセットの最後の時刻など）。あれば確認画面に進まず、カード内に表示する。
  deleteBlocked?: string;
}) {
  const [draft, setDraft] = useState({ ...state.entry }), [created, setCreated] = useState<Option[]>([]);
  const [error, setError] = useState(''), [adding, setAdding] = useState(false), [confirmDelete, setConfirmDelete] = useState(false), [saving, setSaving] = useState(false);
  const locked = useRef(false), imageInput = useRef<HTMLInputElement>(null), [imageBusy, setImageBusy] = useState(false);
  // 「画像追加」：選んだ画像はその日にすぐ保存する（時刻の保存とは別）。カードと入力中の内容はそのまま残す。
  const addImages = async (files: File[]) => {
    if (!onAddImages || !files.length) return;
    setImageBusy(true); setError('');
    try { await onAddImages(files); } catch (error) { setError(errorText(error, '画像を保存できませんでした。')); }
    finally { setImageBusy(false); }
  };
  const patch = (values: Partial<Entry>) => setDraft(old => ({ ...old, ...values }));
  const createTitle = (name: string): string => {
    const option = { id: createId(), name: name.trim() };
    saveOption({ ...data, titles: [...data.titles, ...created] }, option);
    setCreated(old => [...old, option]); return option.id;
  };
  const submit = async (deleting = false) => {
    if (locked.current) return;
    locked.current = true; setSaving(true); setError('');
    try { if (deleting) await onDelete(); else await onSave(draft, created); }
    catch (error) { setError((error as DOMException)?.name === 'QuotaExceededError' ? '保存容量が不足しています。' : (error as Error).message || '保存できませんでした。'); }
    finally { locked.current = false; setSaving(false); }
  };
  const footer = state.mode === 'new' && onAddImages && !confirmDelete ? <>
    <input ref={imageInput} className="image-input" type="file" accept="image/*" multiple hidden aria-label="画像を選択" onChange={e => { const files = Array.from(e.target.files ?? []); e.target.value = ''; void addImages(files); }} />
    <button type="button" className="secondary image-add" disabled={saving || imageBusy} onClick={() => imageInput.current?.click()}>画像追加</button>
  </> : undefined;
  return <Modal className="time-modal" title={confirmDelete ? '時刻を削除' : state.mode === 'new' ? '新規時刻入力' : '時刻の修正'} busy={saving || imageBusy} onClose={onCancel} footer={footer}>
    {confirmDelete ? <>
      <p className="confirm-text">この時刻を削除しますか？</p>
      {state.entry.elapsedTitle && <p className="confirm-text">経過時間タイトル「{state.entry.elapsedTitle}」も削除されます。</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="confirm-actions"><button className="secondary" disabled={saving} onClick={() => { setConfirmDelete(false); setError(''); }}>キャンセル</button><button className="danger-fill" disabled={saving} onClick={() => void submit(true)}>削除</button></div>
    </> : <form className="entry-editor" aria-label={state.mode === 'edit' ? '時刻の編集' : '時刻の追加'} noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
      <fieldset disabled={saving}>
        <div className="editor-input-row">
          <input aria-label="時刻" type="time" step="60" required value={draft.time} onChange={e => patch({ time: e.target.value })} />
          <input aria-label="自由入力タイトル" value={draft.freeTitle} onChange={e => patch({ freeTitle: e.target.value })} />
          <OptionSelect label="タイトル選択" options={[...data.titles, ...created]} value={draft.titleId ?? ''} emptyLabel="選択" onChange={id => patch({ titleId: id || null })} onCreate={createTitle} onAddingChange={setAdding} />
        </div>
        <div className="editor-control-row"><button className="primary" type="submit" disabled={adding}>決定</button><button className="secondary" type="button" onClick={onCancel}>キャンセル</button><label className="check-label"><input type="checkbox" checked={draft.nextDay} onChange={e => patch({ nextDay: e.target.checked })} />翌日</label></div>
        {error && <p className="field-error" role="alert">{error}</p>}
        {state.mode === 'edit' && <button className="danger text-button" type="button" onClick={() => { if (deleteBlocked) { setError(deleteBlocked); return; } setError(''); setConfirmDelete(true); }}>削除</button>}
      </fieldset>
    </form>}
  </Modal>;
}
function DayTitle({ initial, onChange, onFlush }: { initial: string; onChange: (value: string) => void; onFlush: () => void }) {
  const [value, setValue] = useState(initial);
  return <input className="day-title" aria-label="日付タイトル" value={value} onChange={e => { setValue(e.target.value); onChange(e.target.value); }} onBlur={onFlush} />;
}
function ManualCopy({ text }: { text: string }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const select = () => { field.current?.focus(); field.current?.select(); field.current?.setSelectionRange(0, text.length); };
  useEffect(select, [text]);
  return <div className="manual-copy"><p className="field-error">自動コピーできませんでした。</p><textarea ref={field} aria-label="AI確認用テキスト" readOnly value={text} rows={12} /><button className="secondary" onClick={select}>すべて選択</button></div>;
}
function ElapsedContent({ entry, minutes, onDraft, onFlush }: { entry: Entry; minutes: number; onDraft: (value: string) => void; onFlush: () => void }) {
  const [editing, setEditing] = useState(false), [text, setText] = useState(entry.elapsedTitle);
  const duration = `（${formatElapsed(minutes)}）`;
  return editing ? <div className="elapsed-content"><input autoFocus aria-label="経過時間タイトル" value={text} onChange={e => { setText(e.target.value); onDraft(e.target.value); }} onBlur={() => { onFlush(); setEditing(false); }} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }} /><span className="entry-duration">{duration}</span></div>
    : <button className="elapsed-content" aria-label={`${text}${duration}を編集`} onClick={() => setEditing(true)}><span className="entry-title">{text}</span><span className="entry-duration">{duration}</span></button>;
}
// 時刻・経過時間の一覧（日別画面とプリセット編集画面で共通）。
function Timeline({ entries, titles, active, onEdit, onElapsedDraft, onFlush }: {
  entries: Entry[]; titles: Option[]; active?: string; onEdit: (id: string) => void; onElapsedDraft: (id: string, value: string) => void; onFlush: () => void;
}) {
  return <div className="timeline">{timelineRows(entries).map(row => { const key = `${row.kind}:${row.entry.id}`; return <Fragment key={key}><div className={`timeline-row ${row.kind}-row`} data-entry-id={row.entry.id}>
    <span className="current-slot" aria-label={active === key ? '現在の予定' : undefined}>{active === key && <span className="current-icon">▶</span>}</span>
    {row.kind === 'time' ? <div className="entry-content"><button className="entry-time" aria-label={`${pointTime(row.entry)}を修正`} onClick={() => onEdit(row.entry.id)}>{pointTime(row.entry)}</button><span className="entry-title" title={displayTitle(row.entry, titles)}>{displayTitle(row.entry, titles)}</span></div> : <ElapsedContent entry={row.entry} minutes={row.minutes} onDraft={value => onElapsedDraft(row.entry.id, value)} onFlush={onFlush} />}
  </div></Fragment>; })}</div>;
}
function Manager({ data, update }: { data: Data; update: (data: Data) => void }) {
  const [edit, setEdit] = useState<Option | null>(null), [name, setName] = useState(''), [deleting, setDeleting] = useState<Option | null>(null), [error, setError] = useState('');
  return <div className="manager">
    <SortableList items={activeOptions(data)} onChange={items => update(orderOptions(data, items))} label={t => t.name} render={option => <><button className="option-row" onClick={() => { setEdit(option); setName(option.name); setError(''); }}>{option.name}</button><button className="icon-button danger" aria-label={`${option.name}を削除`} onClick={() => setDeleting(option)}><Icon name="trash" /></button></>} />
    <button className="add-option secondary" onClick={() => { setEdit({ id: createId(), name: '' }); setName(''); setError(''); }}>＋ 追加</button>
    {edit && <Modal title={data.titles.some(t => t.id === edit.id) ? '名前を編集' : '新規追加'} onClose={() => setEdit(null)}><form className="option-editor" onSubmit={e => { e.preventDefault(); try { update(saveOption(data, { ...edit, name })); setEdit(null); } catch (error) { setError((error as Error).message); } }}>
      <label>名前<input autoFocus required value={name} onChange={e => setName(e.target.value)} /></label>{error && <p className="field-error" role="alert">{error}</p>}
      <div className="editor-actions"><button type="button" className="secondary" onClick={() => setEdit(null)}>キャンセル</button><button className="primary">保存</button></div>
    </form></Modal>}
    {deleting && <Modal title="候補を削除" onClose={() => setDeleting(null)}><p className="confirm-text">「{deleting.name}」を削除しますか？</p><div className="confirm-actions"><button className="secondary" onClick={() => setDeleting(null)}>キャンセル</button><button className="danger-fill" onClick={() => { update(removeOption(data, deleting.id)); setDeleting(null); setEdit(null); }}>削除</button></div></Modal>}
  </div>;
}
function ClearDayConfirm({ date, entries, now, onConfirm, onCancel }: { date: string; entries: Entry[]; now: Date; onConfirm: () => Promise<void>; onCancel: () => void }) {
  const [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const target = parseDate(date), titled = entries.filter(e => e.elapsedTitle.trim()).length;
  const label = `${target.getFullYear() === now.getFullYear() ? '' : `${target.getFullYear()}年`}${target.getMonth() + 1}月${target.getDate()}日（${['日', '月', '火', '水', '木', '金', '土'][target.getDay()]}）`;
  const confirm = async () => {
    if (locked.current) return;
    locked.current = true; setSaving(true); setError('');
    try { await onConfirm(); }
    catch (error) { setError((error as DOMException)?.name === 'QuotaExceededError' ? '保存容量が不足しています。' : (error as Error).message || '保存できませんでした。'); }
    finally { locked.current = false; setSaving(false); }
  };
  return <Modal className="time-modal" title="予定を全削除" busy={saving} onClose={onCancel}>
    <p className="confirm-text">{label}の時刻{entries.length}件{titled ? `と、経過時間タイトル${titled}件` : ''}を削除します。日付タイトルとメモは残ります。</p>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="confirm-actions"><button className="secondary" disabled={saving} onClick={onCancel}>キャンセル</button><button className="danger-fill" disabled={saving} onClick={() => void confirm()}>削除</button></div>
  </Modal>;
}
// カーソル位置（textarea 内の上端からの距離）を、同じ書式の見えない複製で測る。
function caretOffset(el: HTMLTextAreaElement): { top: number; height: number } {
  const style = getComputedStyle(el), mirror = document.createElement('div'), marker = document.createElement('span');
  for (const name of ['boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'whiteSpace', 'overflowWrap', 'wordBreak', 'tabSize'] as const) mirror.style[name] = style[name];
  Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', height: 'auto', overflow: 'hidden' });
  mirror.textContent = el.value.slice(0, el.selectionEnd); marker.textContent = '​'; mirror.appendChild(marker);
  document.body.appendChild(mirror);
  try { return { top: marker.offsetTop, height: marker.offsetHeight || parseFloat(style.lineHeight) || 24 }; } finally { mirror.remove(); }
}
// 全体メモ。画面の下端まで広げ（CSS の flex）、長文は行数に合わせて伸ばして画面全体をスクロールする。
function FeatureMemo({ initial, onDraft, onFlush }: { initial: string; onDraft: (value: string) => void; onFlush: () => void }) {
  const [value, setValue] = useState(initial);
  const field = useRef<HTMLTextAreaElement>(null);
  // 内容の高さを測って伸縮する。下端までの高さより小さくは flex-grow で広がるので縮みすぎない。
  const fit = useCallback(() => {
    const el = field.current; if (!el) return;
    const border = el.offsetHeight - el.clientHeight;
    el.style.flexGrow = '0'; el.style.height = '0px';
    const content = el.scrollHeight + border;
    el.style.height = `${content}px`; el.style.flexGrow = '';
  }, []);
  // 入力中の行がキーボード（visualViewport）の上に見えるよう、画面全体をスクロールする。
  const revealCaret = useCallback(() => {
    const el = field.current; if (!el || document.activeElement !== el) return;
    const caret = caretOffset(el), box = el.getBoundingClientRect(), viewport = window.visualViewport;
    const top = box.top + caret.top, bottom = top + caret.height, margin = 12;
    const visibleTop = viewport?.offsetTop ?? 0, visibleBottom = visibleTop + (viewport?.height ?? window.innerHeight);
    if (bottom > visibleBottom - margin) window.scrollBy(0, bottom - visibleBottom + margin);
    else if (top < visibleTop + margin) window.scrollBy(0, top - visibleTop - margin);
  }, []);
  useLayoutEffect(fit, [value, fit]);
  useEffect(() => {
    let width = window.innerWidth;
    // 幅が変わったときだけ測り直す（キーボードの出し入れでは高さを変えない）。
    const resize = () => { if (window.innerWidth !== width) { width = window.innerWidth; fit(); } };
    const viewport = window.visualViewport, keyboard = () => requestAnimationFrame(revealCaret);
    window.addEventListener('resize', resize); viewport?.addEventListener('resize', keyboard);
    return () => { window.removeEventListener('resize', resize); viewport?.removeEventListener('resize', keyboard); };
  }, [fit, revealCaret]);
  return <section className="feature-memo" aria-label="全体メモ"><textarea ref={field} className="feature-memo-text" aria-label="全体メモ" value={value}
    onChange={e => { setValue(e.target.value); onDraft(e.target.value); requestAnimationFrame(revealCaret); }}
    onSelect={() => requestAnimationFrame(revealCaret)} onFocus={() => requestAnimationFrame(revealCaret)} onBlur={onFlush} /></section>;
}
const errorText = (error: unknown, fallback: string) => (error as DOMException)?.name === 'QuotaExceededError' ? '保存容量が不足しています。' : (error as Error)?.message || fallback;
// 日ごとの画像。端末内（IndexedDB）にだけ保存し、予定データやバックアップには含めない。
// 並び順どおりに1枚ずつ縦に並べ、タイトルがあれば画像のすぐ上に出す。長押し（約0.5秒）か右クリックでメニューを出す。
const LONG_PRESS_MS = 500, LONG_PRESS_MOVE = 10;
type ImageItem = { id: string; url: string; title: string };
// 画像のタイトル。1行に収まらないときは「…」で省略し、タップで全文と1行を切り替える。
function ImageTitle({ title }: { title: string }) {
  const [expanded, setExpanded] = useState(false);
  return <figcaption className={`image-title${expanded ? ' expanded' : ''}`} onClick={e => {
    const el = e.currentTarget;
    if (expanded || el.scrollWidth > el.clientWidth + 1) setExpanded(!expanded);
  }}>{title}</figcaption>;
}
function ImageTitleEditor({ item, onSave, onCancel }: { item: ImageItem; onSave: (title: string) => Promise<void>; onCancel: () => void }) {
  const [title, setTitle] = useState(item.title), { error, saving, run } = useSubmit();
  const submit = () => void run(() => onSave(title));
  return <Modal className="time-modal" title="タイトル変更" busy={saving} onClose={onCancel}>
    <form className="option-editor" noValidate onSubmit={e => { e.preventDefault(); submit(); }}><label>タイトル<input autoFocus value={title} disabled={saving} onChange={e => setTitle(e.target.value)} /></label></form>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="confirm-actions"><button className="secondary" disabled={saving} onClick={onCancel}>キャンセル</button><button className="primary" disabled={saving} onClick={submit}>決定</button></div>
  </Modal>;
}
// 並び替え：小さなサムネイルとタイトルの一覧をドラッグで並べ替え、「決定」で保存する。
function ImageOrderEditor({ items, onSave, onCancel }: { items: ImageItem[]; onSave: (items: ImageItem[]) => Promise<void>; onCancel: () => void }) {
  const [order, setOrder] = useState(items), { error, saving, run } = useSubmit();
  return <Modal className="time-modal" title="並び替え" busy={saving} onClose={onCancel}>
    <div className="image-order"><SortableList items={order} onChange={setOrder} label={item => item.title || `画像${items.indexOf(item) + 1}`} render={item => <div className="image-order-row">
      <img className="image-thumb" src={item.url} alt="" draggable={false} /><span className="image-order-title">{item.title || `画像${items.indexOf(item) + 1}`}</span>
    </div>} /></div>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="confirm-actions"><button className="secondary" disabled={saving} onClick={onCancel}>キャンセル</button><button className="primary" disabled={saving} onClick={() => void run(() => onSave(order))}>決定</button></div>
  </Modal>;
}
type ImageAction = { kind: 'menu' | 'title' | 'order' | 'delete'; id: string };
function DayImages({ db, date, version }: { db: AppDatabase; date: string; version: number }) {
  const [items, setItems] = useState<ImageItem[]>([]), [error, setError] = useState('');
  const [action, setAction] = useState<ImageAction | null>(null), [busy, setBusy] = useState(false);
  const press = useRef<{ id: number; x: number; y: number; timer: number } | null>(null);
  useEffect(() => {
    let live = true; const urls: string[] = [];
    listImages(db, date).then(list => {
      if (!live) return;
      setItems(list.map(image => { const url = URL.createObjectURL(image.blob); urls.push(url); return { id: image.id, url, title: image.title ?? '' }; }));
    }).catch(() => { if (live) setError('画像を読み込めませんでした。'); });
    return () => { live = false; urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [db, date, version]);
  const cancelPress = () => { if (press.current) { clearTimeout(press.current.timer); press.current = null; } };
  useEffect(() => cancelPress, []);
  const open = (id: string) => { cancelPress(); setError(''); setAction({ kind: 'menu', id }); };
  const close = () => { setAction(null); setError(''); };
  const item = action ? items.find(i => i.id === action.id) : undefined;
  const remove = async () => {
    if (!action || busy) return;
    setBusy(true); setError('');
    try { await deleteImage(db, date, action.id); setItems(old => old.filter(i => i.id !== action.id)); setAction(null); }
    catch (error) { setError(errorText(error, '画像を削除できませんでした。')); }
    finally { setBusy(false); }
  };
  return <>
    {error && !action && <p className="field-error" role="alert">{error}</p>}
    {items.length > 0 && <div className="day-images" role="group" aria-label="画像">{items.map((image, index) => <figure key={image.id} className="day-image-item">
      {image.title && <ImageTitle title={image.title} />}
      <img className="day-image" src={image.url} alt={image.title || `画像${index + 1}`} draggable={false}
        onPointerDown={e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          cancelPress();
          press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: window.setTimeout(() => open(image.id), LONG_PRESS_MS) };
        }}
        onPointerMove={e => { const p = press.current; if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > LONG_PRESS_MOVE) cancelPress(); }}
        onPointerUp={cancelPress} onPointerCancel={cancelPress} onPointerLeave={cancelPress}
        // Android の長押しメニュー（画像の保存・共有など）とパソコンの右クリックメニューを出さず、この画像のメニューにする。
        onContextMenu={e => { e.preventDefault(); if (!action) open(image.id); }} />
    </figure>)}</div>}
    {action?.kind === 'menu' && item && <Modal title="画像" onClose={close}><nav className="menu-items">
      <button onClick={() => setAction({ kind: 'title', id: item.id })}>タイトル変更<Icon name="right" /></button>
      {items.length >= 2 && <button onClick={() => setAction({ kind: 'order', id: item.id })}>並び替え<Icon name="right" /></button>}
      <button className="danger" onClick={() => { setError(''); setAction({ kind: 'delete', id: item.id }); }}>削除<Icon name="right" /></button>
    </nav></Modal>}
    {action?.kind === 'title' && item && <ImageTitleEditor item={item} onCancel={close} onSave={async title => {
      await setImageTitle(db, date, item.id, title);
      setItems(old => old.map(i => i.id === item.id ? { ...i, title: title.trim() } : i)); setAction(null);
    }} />}
    {action?.kind === 'order' && <ImageOrderEditor items={items} onCancel={close} onSave={async order => {
      await setImageOrder(db, date, order.map(i => i.id)); setItems(order); setAction(null);
    }} />}
    {action?.kind === 'delete' && <Modal className="time-modal" title="画像を削除" busy={busy} onClose={close}>
      <p className="confirm-text">この画像を削除しますか？</p>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="confirm-actions"><button className="secondary" disabled={busy} onClick={close}>キャンセル</button><button className="danger-fill" disabled={busy} onClick={() => void remove()}>削除</button></div>
    </Modal>}
  </>;
}
// 保存に成功してから閉じる処理をまとめる（二重押しを防ぎ、失敗時はカード内に表示）。
function useSubmit() {
  const [error, setError] = useState(''), [saving, setSaving] = useState(false), locked = useRef(false);
  const run = async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setSaving(true); setError('');
    try { await action(); } catch (error) { setError(errorText(error, '保存できませんでした。')); }
    finally { locked.current = false; setSaving(false); }
  };
  return { error, setError, saving, run };
}
function PresetCreate({ data, onSave, onCancel }: { data: Data; onSave: (name: string) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState(''), [overwrite, setOverwrite] = useState(false), { error, setError, saving, run } = useSubmit();
  const submit = () => {
    if (!name.trim() || /[\r\n]/.test(name)) { setError('名前を入力してください。'); return; }
    if (!overwrite && findPreset(data, name)) { setError(''); setOverwrite(true); return; }
    void run(() => onSave(name));
  };
  return <Modal className="time-modal" title={overwrite ? 'プリセットを上書き' : 'プリセット作成'} busy={saving} onClose={onCancel}>
    {overwrite ? <p className="confirm-text">「{name.trim()}」はすでにあります。上書きしますか？</p> : <form className="option-editor" noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
      <label>名前<input autoFocus value={name} disabled={saving} onChange={e => setName(e.target.value)} /></label>
    </form>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="confirm-actions"><button className="secondary" disabled={saving} onClick={() => overwrite ? setOverwrite(false) : onCancel()}>キャンセル</button><button className="primary" disabled={saving} onClick={submit}>{overwrite ? '上書き' : '保存'}</button></div>
  </Modal>;
}
// プリセット読み込み：一覧から選んでその日に反映するだけの画面（名前の変更・削除は「プリセット管理」で行う）。
function PresetLoad({ data, hasEntries, onApply, onCancel }: {
  data: Data; hasEntries: boolean; onApply: (preset: Preset, mode: 'replace' | 'add') => Promise<void>; onCancel: () => void;
}) {
  const [applying, setApplying] = useState<Preset | null>(null), { error, setError, saving, run } = useSubmit();
  const presets = data.presets ?? [];
  return <Modal className="time-modal" title="プリセット読み込み" busy={saving} onClose={onCancel}>
    {applying ? <p className="confirm-text">この日にはすでに予定があります。「{applying.name}」を上書きしますか？ それとも今の予定に追加しますか？</p>
      : presets.length ? <div className="preset-list">{presets.map(preset => <div className="preset-row" key={preset.id}>
        <button className="option-row" disabled={saving} aria-label={`${preset.name}を読み込む`} onClick={() => { setError(''); if (hasEntries) setApplying(preset); else void run(() => onApply(preset, 'add')); }}><span className="preset-name">{preset.name}</span><span className="preset-count">{preset.entries.length}件</span></button>
      </div>)}</div> : <p className="confirm-text">プリセットがありません</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
    {applying && <div className="confirm-actions"><button className="secondary" disabled={saving} onClick={() => { setError(''); setApplying(null); }}>キャンセル</button><button className="secondary" disabled={saving} onClick={() => void run(() => onApply(applying, 'add'))}>追加</button><button className="primary" disabled={saving} onClick={() => void run(() => onApply(applying, 'replace'))}>上書き</button></div>}
  </Modal>;
}
// プリセットの名前の変更（同じ名前は不可）。プリセット管理の一覧と編集画面のメニューで共通。
function PresetRename({ preset, onSave, onCancel }: { preset: Preset; onSave: (name: string) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState(preset.name), { error, saving, run } = useSubmit();
  const submit = () => void run(() => onSave(name));
  return <Modal className="time-modal" title="プリセット名の変更" busy={saving} onClose={onCancel}>
    <form className="option-editor" noValidate onSubmit={e => { e.preventDefault(); submit(); }}><label>名前<input autoFocus value={name} disabled={saving} onChange={e => setName(e.target.value)} /></label></form>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="confirm-actions"><button className="secondary" disabled={saving} onClick={onCancel}>キャンセル</button><button className="primary" disabled={saving} onClick={submit}>保存</button></div>
  </Modal>;
}
// プリセットの削除（確認あり）。
function PresetDelete({ preset, onConfirm, onCancel }: { preset: Preset; onConfirm: () => Promise<void>; onCancel: () => void }) {
  const { error, saving, run } = useSubmit();
  return <Modal className="time-modal" title="プリセットを削除" busy={saving} onClose={onCancel}>
    <p className="confirm-text">「{preset.name}」を削除しますか？</p>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="confirm-actions"><button className="secondary" disabled={saving} onClick={onCancel}>キャンセル</button><button className="danger-fill" disabled={saving} onClick={() => void run(onConfirm)}>削除</button></div>
  </Modal>;
}
type PresetAction = { kind: 'rename' | 'remove'; preset: Preset };
// プリセット管理（一覧）：名前だけを並べ、行をタップすると編集画面を開く。新しいプリセットはここでは作らない。
function PresetManager({ data, onOpen, onAction }: { data: Data; onOpen: (preset: Preset) => void; onAction: (action: PresetAction) => void }) {
  const presets = data.presets ?? [];
  return <div className="manager">
    {presets.length ? presets.map(preset => <div className="sort-row preset-manage-row" key={preset.id}>
      <button className="option-row" aria-label={`${preset.name}を編集`} onClick={() => onOpen(preset)}>{preset.name}</button>
      <button className="icon-button" aria-label={`${preset.name}の名前を変更`} onClick={() => onAction({ kind: 'rename', preset })}><Icon name="edit" /></button>
      <button className="icon-button danger" aria-label={`${preset.name}を削除`} onClick={() => onAction({ kind: 'remove', preset })}><Icon name="trash" /></button>
    </div>) : <p className="confirm-text empty-presets">プリセットがありません</p>}
  </div>;
}// PWA版の版（ビルドした日時）。ビルド時に PWA版の HTML だけに埋め込むため、単一HTML版では空になる。
const appVersion = () => document.querySelector<HTMLMetaElement>('meta[name="app-version"]')?.content ?? '';
const UPDATE_TIMEOUT_MS = 15_000;
// Service Worker の更新を確認し、新しい版があれば有効になるまで待って、有効な Service Worker の版を返す。
// 通信するのは同じ公開場所の sw.js と、Service Worker が取得するアプリのファイルだけ。
async function activeVersion(): Promise<string> {
  const registration = await navigator.serviceWorker.getRegistration() ?? await navigator.serviceWorker.register('./sw.js', { scope: './' });
  await registration.update();
  const next = registration.installing ?? registration.waiting;
  if (next) await new Promise<void>((resolve, reject) => {
    const check = () => { if (next.state === 'activated') resolve(); else if (next.state === 'redundant') reject(new Error('新しい版を準備できませんでした。')); };
    next.addEventListener('statechange', check); check();
  });
  const worker = registration.active;
  if (!worker) throw new Error('有効な版がありません。');
  return new Promise(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = event => { channel.port1.close(); resolve(String(event.data)); };
    worker.postMessage('version', [channel.port2]);
  });
}
// メニューのカードの下に置く「最新版に更新」と今の版。メニューを閉じたら、確認中でも読み込み直さない。
function UpdateFooter({ version, onSave }: { version: string; onSave: () => Promise<void> }) {
  const [checking, setChecking] = useState(false), [message, setMessage] = useState('');
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);
  const update = async () => {
    const id = ++run.current, finish = (text: string) => { if (run.current === id) { run.current++; setChecking(false); setMessage(text); } };
    setChecking(true); setMessage('');
    const timer = window.setTimeout(() => finish('更新を確認できませんでした'), UPDATE_TIMEOUT_MS);
    let latest: string;
    try { latest = await activeVersion(); } catch { finish('更新を確認できませんでした'); return; } finally { clearTimeout(timer); }
    if (run.current !== id) return;
    // 起動時の裏の更新で Service Worker だけ新しくなっている場合も、版の違いで見分ける。
    if (latest === version) { finish('最新版です'); return; }
    try { await onSave(); } catch { finish('保存できなかったため更新を中止しました'); return; }
    if (run.current === id) window.location.reload();
  };
  return <>
    <div className="update-info"><span className="update-version">版 {version.slice(0, 16)}</span><span className="update-message" role="status">{message}</span></div>
    <button type="button" className="secondary update-button" disabled={checking} onClick={() => void update()}>{checking ? '確認中…' : '最新版に更新'}</button>
  </>;
}
// 更新履歴（見るだけの画面）。古い順に並べ、最新を一番下にする。内容は src/changelog.ts に書く。
function Changelog() {
  return <section className="manager changelog" aria-label="更新履歴">{CHANGELOG.map(day => <section className="changelog-day" key={day.date}>
    <h2>{day.date}</h2><ul>{day.items.map((item, index) => <li key={index}>{item}</li>)}</ul>
  </section>)}</section>;
}
export default function App() {
  const [data, setData] = useState<Data | null>(null), [storageError, setStorageError] = useState(''), [storageNotice, setStorageNotice] = useState(''), [loadError, setLoadError] = useState(false);
  const db = useRef<AppDatabase | null>(null), saverRef = useRef<Autosave | null>(null);
  saverRef.current ??= new Autosave({ key: autosaveKey(), save: async next => { await persistData(db.current!, next); setStorageError(''); }, onError: error => setStorageError((error as DOMException)?.name === 'QuotaExceededError' ? '保存容量が不足しています。入力内容は保持しています。' : '保存できませんでした。入力内容は保持しています。') });
  const saver = saverRef.current;
  const [now, setNow] = useState(() => new Date()), [month, setMonth] = useState(() => ({ year: new Date().getFullYear(), month: new Date().getMonth() }));
  const [selected, setSelected] = useState<string | null>(null), [view, setView] = useState<'calendar' | 'ten-days'>('calendar');
  const listPosition = useRef<ListPosition | null>(null);
  const [menu, setMenu] = useState(false), [manager, setManager] = useState<'titles' | 'data' | 'presets' | null>(null), [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [copyNotice, setCopyNotice] = useState(''), [manualCopy, setManualCopy] = useState<string | null>(null), [copyBusy, setCopyBusy] = useState(false);
  const copyLock = useRef(false);
  const [clearing, setClearing] = useState<Entry[] | null>(null);
  const [presetDialog, setPresetDialog] = useState<'choose' | 'create' | 'load' | null>(null), [imageVersion, setImageVersion] = useState(0);
  // 更新履歴は今の画面に重ねて開く（プリセット編集画面などの状態を残し、戻るボタンで元の画面に戻す）。
  const [history, setHistory] = useState(false), historyReturn = useRef(0);
  const [version] = useState(appVersion);
  // プリセット編集画面：開いている間だけ時刻に ID を付けて、日別画面と同じ部品で編集する。
  const [presetView, setPresetView] = useState<{ id: string; entries: Entry[] } | null>(null), [presetEditor, setPresetEditor] = useState<EditorState | null>(null);
  const [presetAction, setPresetAction] = useState<PresetAction | null>(null), presetViewRef = useRef(presetView);
  presetViewRef.current = presetView;
  const init = async () => {
    setLoadError(false); setStorageError('');
    try {
      db.current ??= await openAppDatabase();
      setStorageNotice('mode' in db.current && db.current.mode === 'memory' ? 'このブラウザーでは端末に保存できません。閉じる前にエクスポートしてください。' : '');
      const saved = await loadData(db.current);
      const restored = saver.initialize(saved); setData(restored); void saver.flush().catch(() => {});
    } catch { setLoadError(true); setStorageError('データを読み込めませんでした。'); }
  };
  useEffect(() => { void init(); return () => { saver.leave(); saver.stop(); }; }, []);
  useEffect(() => {
    const leave = () => saver.leave();
    // 毎秒の更新はしない。現在時刻は、アプリに戻ったとき・操作したときに取り直す。
    const refresh = () => setNow(old => { const next = new Date(); return dateKey(next) === dateKey(old) && next.getHours() === old.getHours() && next.getMinutes() === old.getMinutes() ? old : next; });
    const visibility = () => { refresh(); if (document.visibilityState === 'hidden') leave(); };
    window.addEventListener('pagehide', leave); window.addEventListener('beforeunload', leave); document.addEventListener('visibilitychange', visibility);
    window.addEventListener('focus', refresh); document.addEventListener('pointerdown', refresh, true); document.addEventListener('keydown', refresh, true);
    return () => {
      window.removeEventListener('pagehide', leave); window.removeEventListener('beforeunload', leave); document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('focus', refresh); document.removeEventListener('pointerdown', refresh, true); document.removeEventListener('keydown', refresh, true);
    };
  }, [saver]);
  useEffect(() => {
    if (!copyNotice) return;
    const timer = window.setTimeout(() => setCopyNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [copyNotice]);
  // 日付が変わる瞬間に1回だけ更新する（今日の色付けを正しい日に移す）。今日の日別画面を開いているときだけ、
  // 「▶」のために分の切り替わりでも1回更新する。
  useEffect(() => {
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    const target = selected === dateKey(now) ? Math.min(midnight, (Math.floor(now.getTime() / 60000) + 1) * 60000) : midnight;
    const timer = window.setTimeout(() => setNow(new Date()), Math.max(0, target - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [now, selected]);
  const flush = useCallback(() => { void saver.flush().catch(() => {}); if (saver.data) setData(saver.data); }, [saver]);
  const update = (next: Data) => { if (!busy) { saver.update(next, true); setData(next); } };
  const textUpdate = (next: Data) => { if (!busy) saver.update(next); };
  const draftMemo = useCallback((date: string, memo: string) => { if (saver.data) saver.update(setDay(saver.data, date, { memo })); }, [saver]);
  const selectDate = (key: string) => { flush(); setDaySlide(''); setSelected(key); setEditor(null); };
  const back = () => { if (busy) return; flush(); if (history) setHistory(false); else if (presetView) { setPresetView(null); setPresetEditor(null); } else if (manager) setManager(null); else if (selected) {
    // 1日ずつ戻らず元の画面へ。カレンダーから来たときは最後に表示していた日の月を表示する。
    if (view === 'calendar') { const last = parseDate(selected); setSlide(''); setMonth({ year: last.getFullYear(), month: last.getMonth() }); }
    setSelected(null); setEditor(null); setDaySlide('');
  } else { setSlide(''); setMonth({ year: now.getFullYear(), month: now.getMonth() }); setView('calendar'); } };
  const importData = async (replacement: Data) => {
    await saver.prepareImport(); const restored = await replaceData(db.current!, replacement); saver.acceptSaved(restored);
    setData(restored); setStorageError(''); setSelected(null); setEditor(null); setManager(null); setPresetView(null); setPresetEditor(null);
  };
  const commitTimeChange = async (next: Data) => {
    await saver.flush();
    await persistData(db.current!, next);
    saver.acceptSaved(next); setData(next); setStorageError(''); setEditor(null);
  };
  const copyForAi = async (container: HTMLElement) => {
    if (copyLock.current || !selected || manager || !saver.data) return;
    setCopyNotice('');
    const text = buildAiReview(selected, saver.data.days[selected]?.entries ?? [], saver.data.titles);
    if (text === null) { setMenu(false); setCopyNotice('予定がありません'); return; }
    copyLock.current = true; setCopyBusy(true);
    try {
      if (await copyReviewText(text, container)) { setMenu(false); setCopyNotice('コピーしました'); }
      else setManualCopy(text);
    } finally { copyLock.current = false; setCopyBusy(false); }
  };
  const startClear = () => {
    if (!selected || manager || !saver.data) return;
    flush();
    const entries = saver.data.days[selected]?.entries ?? [];
    setMenu(false); setCopyNotice('');
    if (!entries.length) { setCopyNotice('削除する予定がありません'); return; }
    setEditor(null); setClearing(entries);
  };
  // プリセットの保存・反映など、保存に成功してから画面を閉じる変更。
  const commitData = async (next: Data) => {
    await saver.flush();
    await persistData(db.current!, next);
    saver.acceptSaved(next); setData(next); setStorageError('');
  };
  const hasEntries = !!(data && selected && data.days[selected]?.entries.length);
  // メニューの「プリセット管理」：日別画面では作成・読み込み・編集を選ぶ画面を出し、それ以外の画面では一覧へ移る。
  const openPresets = () => {
    flush(); setMenu(false); setCopyNotice(''); setEditor(null);
    if (dayScreen) setPresetDialog('choose'); else openManager('presets');
  };
  // 管理画面を開く。更新履歴から移るときは、更新履歴を閉じて上から表示する。
  const openManager = (next: 'titles' | 'data' | 'presets') => {
    setMenu(false); setEditor(null); setManager(next);
    if (history) { historyReturn.current = 0; setHistory(false); setPresetView(null); setPresetEditor(null); }
  };
  const presetName = presetView ? data?.presets?.find(p => p.id === presetView.id)?.name ?? '' : '';
  const currentPreset = presetView ? data?.presets?.find(p => p.id === presetView.id) : undefined;
  // プリセット編集画面の変更はすぐ保存する（経過時間タイトルは自動保存と同じく少し待ってから保存）。
  const commitPreset = async (next: Data, entries: Entry[]) => { await commitData(next); setPresetView(old => old && { ...old, entries }); };
  const openMenu = () => { flush(); if (!history) historyReturn.current = window.scrollY; setManualCopy(null); setCopyNotice(''); setMenu(true); };
  const calendarScreen = !selected && !manager && !history && view === 'calendar';
  // カレンダー画面のスクロール位置。ほかの画面へ移るときは上から表示し、戻ったら元の位置に戻す。
  // メニューなどのモーダル表示中（body を固定している間）の値は記録しない。
  const calendarScroll = useRef(0), wasCalendar = useRef(calendarScreen);
  useLayoutEffect(() => {
    if (!calendarScreen) return;
    const save = () => { if (document.body.style.position !== 'fixed') calendarScroll.current = window.scrollY; };
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [calendarScreen]);
  useLayoutEffect(() => {
    if (calendarScreen && !wasCalendar.current) window.scrollTo(0, calendarScroll.current);
    else if (!calendarScreen && wasCalendar.current) window.scrollTo(0, 0);
    wasCalendar.current = calendarScreen;
  }, [calendarScreen]);
  // 更新履歴は一番下（最新）から表示し、閉じたら元の画面のスクロール位置に戻す。
  const wasHistory = useRef(history);
  useLayoutEffect(() => {
    if (history === wasHistory.current) return;
    window.scrollTo(0, history ? document.documentElement.scrollHeight : historyReturn.current);
    wasHistory.current = history;
  }, [history]);
  // 月の切り替え（スワイプ・ドラッグ・← →キー）。slide はアニメーションの向き。
  const [slide, setSlide] = useState<'' | 'next' | 'prev'>('');
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null), swipedAt = useRef(-Infinity);
  const shiftMonth = (delta: number) => {
    setSlide(delta > 0 ? 'next' : 'prev');
    setMonth(old => { const d = new Date(old.year, old.month + delta, 1); return { year: d.getFullYear(), month: d.getMonth() }; });
  };
  const isThisMonth = month.year === now.getFullYear() && month.month === now.getMonth();
  // 右スワイプ・← キー：今月なら予定一覧を開き（画面が右へ流れる）、それ以外の月なら1か月前へ。
  const listSlide = useRef(false);
  const openList = () => { listPosition.current = null; listSlide.current = true; setView('ten-days'); };
  const swipeBack = () => { if (isThisMonth) openList(); else shiftMonth(-1); };
  const swipeBackRef = useRef(swipeBack); swipeBackRef.current = swipeBack;
  const shellRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = shellRef.current; if (!el || view !== 'ten-days' || !listSlide.current) return;
    listSlide.current = false;
    el.classList.remove('slide-prev'); void el.offsetWidth; el.classList.add('slide-prev');
    const done = () => el.classList.remove('slide-prev');
    // 動きを減らす設定などでアニメーションがないときは、すぐに外す。
    if (getComputedStyle(el).animationName === 'none') { done(); return; }
    el.addEventListener('animationend', done, { once: true });
    return () => el.removeEventListener('animationend', done);
  }, [view]);
  useEffect(() => {
    if (!data || !calendarScreen || menu) return;
    const keydown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || document.querySelector('dialog[open]')) return;
      if ((e.target as Element | null)?.closest?.('input,textarea,select,[contenteditable]')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); swipeBackRef.current(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); shiftMonth(1); }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [data, calendarScreen, menu]);
  const swipeHandlers = {
    onPointerDown: (e: ReactPointerEvent) => {
      const edge = 24; swipedAt.current = -Infinity;
      // 画面の左右の端から始めた操作は Android の「戻る」と競合するため扱わない。
      swipe.current = !e.isPrimary || e.button !== 0 || e.clientX < edge || e.clientX > window.innerWidth - edge ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e: ReactPointerEvent) => {
      const start = swipe.current; swipe.current = null;
      if (!start || start.id !== e.pointerId) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) >= 50 && Math.abs(dx) >= 1.5 * Math.abs(dy)) { swipedAt.current = e.timeStamp; if (dx < 0) shiftMonth(1); else swipeBack(); }
    },
    onPointerCancel: () => { swipe.current = null; },
    // スワイプ直後のクリックでは日付を開かない。
    onClickCapture: (e: ReactMouseEvent) => { if (e.timeStamp - swipedAt.current < 600) { e.preventDefault(); e.stopPropagation(); } swipedAt.current = -Infinity; },
  };
  // 日付のマスは作り直さず（触れている要素を消さないため）、アニメーションだけをやり直す。
  const gridRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const grid = gridRef.current; if (!grid) return;
    grid.classList.remove('slide-next', 'slide-prev');
    if (slide) { void grid.offsetWidth; grid.classList.add(`slide-${slide}`); }
  }, [month, slide]);
  // 日別画面の日付移動（横スワイプ・← →キー）。入力中・カードやメニューが開いているとき・プリセット編集画面では動かさない。
  const [daySlide, setDaySlide] = useState<'' | 'next' | 'prev'>('');
  const daySwipe = useRef<{ id: number; x: number; y: number } | null>(null), daySwipedAt = useRef(-Infinity), dayRef = useRef<HTMLElement>(null);
  const dayScreen = !!selected && !manager && !presetView && !history;
  const typing = () => !!(document.activeElement as Element | null)?.closest?.('input,textarea,select,[contenteditable]');
  // キーボードが実際に出ているか（見えている高さが画面より大きく減っているか）。フォーカスが残っていてもキーボードを閉じていれば入力中としない。
  const keyboardOpen = () => { const vv = window.visualViewport; return typing() && !!vv && window.innerHeight - vv.height * vv.scale > 120; };
  const dialogsClosed = () => dayScreen && !editor && !menu && !clearing && !presetDialog && !document.querySelector('dialog[open]');
  // スワイプはキーボード表示中だけ無効。← → キーは入力欄にフォーカスがあるときは無効（今までどおり）。
  const canSwipeDay = () => dialogsClosed() && !keyboardOpen();
  const canMoveDay = () => dialogsClosed() && !typing();
  const moveDay = (delta: number) => {
    if (!selected) return;
    // 入力欄にフォーカスが残っていれば外し（入力途中の内容を確定させ）、メモ・日付タイトル・経過時間タイトルを保存してから移る。
    if (typing()) (document.activeElement as HTMLElement).blur();
    flush();
    const next = parseDate(selected); next.setDate(next.getDate() + delta);
    setDaySlide(delta > 0 ? 'next' : 'prev'); setSelected(dateKey(next)); setEditor(null);
  };
  const moveDayRef = useRef(moveDay), canMoveDayRef = useRef(canMoveDay);
  moveDayRef.current = moveDay; canMoveDayRef.current = canMoveDay;
  useEffect(() => {
    if (!dayScreen) return;
    const keydown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !canMoveDayRef.current()) return;
      if ((e.target as Element | null)?.closest?.('input,textarea,select,[contenteditable]')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); moveDayRef.current(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); moveDayRef.current(1); }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [dayScreen]);
  const daySwipeHandlers = {
    onPointerDown: (e: ReactPointerEvent) => {
      const edge = 24; daySwipedAt.current = -Infinity;
      // 入力欄・メモ欄・日付タイトルの上や、画面の左右の端から始めた操作は扱わない。
      daySwipe.current = !e.isPrimary || e.button !== 0 || e.clientX < edge || e.clientX > window.innerWidth - edge || (e.target as Element).closest('input,textarea,select,[contenteditable]') || !canSwipeDay() ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e: ReactPointerEvent) => {
      const start = daySwipe.current; daySwipe.current = null;
      if (!start || start.id !== e.pointerId || !canSwipeDay()) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) >= 50 && Math.abs(dx) >= 1.5 * Math.abs(dy)) { daySwipedAt.current = e.timeStamp; moveDay(dx < 0 ? 1 : -1); }
    },
    onPointerCancel: () => { daySwipe.current = null; },
    // スワイプ直後のクリックは、時刻や経過時間行のタップとして扱わない。
    onClickCapture: (e: ReactMouseEvent) => { if (e.timeStamp - daySwipedAt.current < 600) { e.preventDefault(); e.stopPropagation(); } daySwipedAt.current = -Infinity; },
  };
  useLayoutEffect(() => {
    const el = dayRef.current; if (!el) return;
    el.classList.remove('slide-next', 'slide-prev');
    if (daySlide) { void el.offsetWidth; el.classList.add(`slide-${daySlide}`); }
  }, [selected, daySlide]);
  const day = data && selected ? data.days[selected] ?? emptyDay() : emptyDay();
  const today = dateKey(now), selectedDate = selected ? parseDate(selected) : null;
  const active = selected ? currentTimelineRow(selected, day.entries, now) : undefined;
  const headerTitle = history ? '更新履歴' : manager ? manager === 'data' ? 'データ管理' : manager === 'presets' ? presetView ? presetName : 'プリセット管理' : '予定タイトル一覧' : selectedDate ? `${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日` : view === 'ten-days' ? '予定一覧' : 'スケジュール';
  return <main ref={shellRef} className={`app-shell${calendarScreen ? ' no-header' : ''}${dayScreen ? ' day-screen' : ''}`}>
    {!calendarScreen && <header className="app-header">
      {(history || selected || manager || view === 'ten-days') ? <button className="icon-button back-button" aria-label={history ? '更新履歴を閉じる' : presetView ? 'プリセット管理に戻る' : manager ? '管理画面を閉じる' : selected && view === 'ten-days' ? '予定一覧に戻る' : 'カレンダーに戻る'} disabled={busy} onClick={back}><Icon name="back" /></button> : <span className="brand-mark" aria-hidden="true">日</span>}
      <div className="header-title"><h1>{headerTitle}</h1>{selectedDate && !manager && !history && <span className={`date-weekday weekday-${(selectedDate.getDay() + 6) % 7}`}>{['日', '月', '火', '水', '木', '金', '土'][selectedDate.getDay()]}曜日{selected === today ? ' ・ 今日' : ''}</span>}</div>
      <button className="icon-button" aria-label="メニュー" disabled={busy} onClick={openMenu}><Icon name="menu" /></button>
    </header>}
    {storageNotice && <div className="storage-error" role="alert">{storageNotice}</div>}
    {storageError && <div className="storage-error" role="alert"><span>{storageError}</span><button disabled={busy} onClick={() => loadError ? void init() : flush()}>再試行</button></div>}
    {!data ? <div className="loading" role="status">{loadError ? '読み込みエラー' : '読み込み中…'}</div> : history ? <Changelog /> : manager === 'data' ? <DataManager getData={() => saver.data!} onImport={importData} onBusyChange={setBusy} /> : manager === 'presets' ? presetView ? <section className="day-detail preset-detail" aria-label="プリセットの時刻">
      <div className="day-meta preset-meta"><span className="preset-meta-space" /><button className="icon-button add-time" aria-label="時刻を追加" onClick={() => { flush(); setPresetEditor({ mode: 'new', entry: { id: createId(), time: '', nextDay: false, freeTitle: '', titleId: null, elapsedTitle: '' } }); }}>＋</button></div>
      <div className="schedule-area"><Timeline entries={presetView.entries} titles={data.titles} onFlush={flush} onEdit={id => { flush(); setPresetEditor({ mode: 'edit', entry: { ...presetView.entries.find(e => e.id === id)! } }); }} onElapsedDraft={(id, value) => {
        const view = presetViewRef.current; if (!view || /[\r\n]/.test(value)) return;
        const entries = view.entries.map(e => e.id === id ? { ...e, elapsedTitle: value } : e);
        setPresetView({ ...view, entries }); textUpdate(setPresetEntries(saver.data!, view.id, entries));
      }} /></div>
    </section> : <PresetManager data={data} onAction={setPresetAction} onOpen={preset => { flush(); setPresetView({ id: preset.id, entries: presetViewEntries(preset) }); }} /> : manager ? <Manager data={data} update={update} /> : !selected && view === 'ten-days' ? <TenDayList data={data} today={now} position={listPosition} onSelect={selectDate} /> : !selected ? <section className="calendar" aria-label="月間カレンダー">
      <div className="month-navigation"><div><span className="year-label">{month.year}</span><h2>{month.month + 1}<span>月</span></h2></div><div className="month-controls"><button className="today-button" onClick={() => shiftMonth(-1)}>前月</button>{!isThisMonth && <button className="today-button" onClick={() => { setSlide(''); setMonth({ year: now.getFullYear(), month: now.getMonth() }); }}>今月</button>}<button className="icon-button" aria-label="メニュー" disabled={busy} onClick={openMenu}><Icon name="menu" /></button></div></div>
      <div className="calendar-swipe" {...swipeHandlers}><div className="weekday-grid">{weekdays.map((w, i) => <span key={w} className={`weekday-${i}`}>{w}</span>)}</div><div ref={gridRef} className="calendar-grid">{calendarDays(month.year, month.month).map((date, index) => { const key = dateKey(date), has = !!data.days[key]?.entries.length || !!data.days[key]?.title.trim(); return <button key={index} className={`calendar-day weekday-${(date.getDay() + 6) % 7} ${date.getMonth() !== month.month ? 'outside-month' : ''} ${key === today ? 'is-today' : ''}`} aria-label={`${key}${key === today ? ' 今日' : ''}${has ? ' 予定あり' : ''}`} onClick={() => selectDate(key)}><span className="day-number">{date.getDate()}</span><span className={`event-dot ${has ? 'visible' : ''}`} aria-hidden="true" /></button>; })}</div></div>
      <FeatureMemo initial={data.featureMemo ?? ''} onDraft={featureMemo => textUpdate({ ...saver.data!, featureMemo })} onFlush={flush} />
    </section> : <section className="day-detail day-swipe" aria-label="日別予定" ref={dayRef} {...daySwipeHandlers}>
      <div className="day-meta"><DayTitle key={selected} initial={day.title} onChange={title => textUpdate(setDay(saver.data!, selected, { title }))} onFlush={flush} /><button className="icon-button add-time" aria-label="時刻を追加" onClick={() => { flush(); setEditor({ mode: 'new', entry: { id: createId(), time: '', nextDay: false, freeTitle: '', titleId: null, elapsedTitle: '' } }); }}>＋</button></div>
      <div className="schedule-area">
        <Timeline entries={day.entries} titles={data.titles} active={active} onFlush={flush} onEdit={id => { flush(); setEditor({ mode: 'edit', entry: { ...saver.data!.days[selected].entries.find(e => e.id === id)! } }); }} onElapsedDraft={(id, value) => textUpdate(setElapsedTitle(saver.data!, selected, id, value))} />
        {db.current && <DayImages key={selected} db={db.current} date={selected} version={imageVersion} />}
      </div>
      <MemoField key={selected} date={selected} initialValue={day.memo} onDraft={draftMemo} onFlush={flush} />
    </section>}
    {editor && data && selected && <EntryEditor key={editor.entry.id} state={editor} data={data} onCancel={() => setEditor(null)} onAddImages={async files => {
      // 1枚ずつ保存し、失敗したらそこで止める（それまでに保存した画像は残す）。
      try { for (const file of files) await addImage(db.current!, selected, file, createId()); }
      finally { setImageVersion(v => v + 1); }
    }} onSave={async (entry, created) => {
      let next = saver.data!;
      for (const option of created) next = saveOption(next, option);
      await commitTimeChange(saveEntry(next, selected, entry));
    }} onDelete={async () => {
      if (editor.mode !== 'edit') return;
      await commitTimeChange(removeEntry(saver.data!, selected, editor.entry.id));
    }} />}
    {clearing && data && selected && <ClearDayConfirm date={selected} entries={clearing} now={now} onCancel={() => setClearing(null)} onConfirm={async () => {
      await commitTimeChange(clearEntries(saver.data!, selected)); setClearing(null);
    }} />}
    {menu && <Modal title={manualCopy !== null ? 'AI確認用コピー' : 'メニュー'} busy={copyBusy} onClose={() => setMenu(false)} footer={manualCopy === null && version && 'serviceWorker' in navigator ? <UpdateFooter version={version} onSave={() => saver.flush()} /> : undefined}>{manualCopy !== null ? <ManualCopy text={manualCopy} /> : <nav className="menu-items">{presetView && !history ? <>
      <button onClick={() => { setMenu(false); if (currentPreset) setPresetAction({ kind: 'rename', preset: currentPreset }); }}>名前の変更<Icon name="right" /></button>
      <button className="danger" onClick={() => { setMenu(false); if (currentPreset) setPresetAction({ kind: 'remove', preset: currentPreset }); }}>このプリセットを削除<Icon name="right" /></button>
    </> : <>
      <button disabled={copyBusy} onClick={() => openManager('titles')}>予定タイトル一覧<Icon name="right" /></button>
      <button disabled={copyBusy} onClick={openPresets}>プリセット管理<Icon name="right" /></button>
      <button disabled={copyBusy} onClick={() => openManager('data')}>データ管理<Icon name="right" /></button>
      {dayScreen && <button disabled={copyBusy} onClick={event => { void copyForAi(event.currentTarget.closest('section')!); }}>AI確認用コピー<Icon name="right" /></button>}
      {dayScreen && <button className="danger" disabled={copyBusy} onClick={startClear}>この日の予定を全削除<Icon name="right" /></button>}
    </>}
      <button disabled={copyBusy} onClick={() => { setMenu(false); setHistory(true); }}>更新履歴<Icon name="right" /></button></nav>}</Modal>}
    {presetDialog === 'create' && data && selected && <PresetCreate data={data} onCancel={() => setPresetDialog(null)} onSave={async name => {
      await commitData(savePreset(saver.data!, selected, name)); setPresetDialog(null); setCopyNotice(`プリセット「${name.trim()}」を保存しました`);
    }} />}
    {presetDialog === 'choose' && selected && <Modal title="プリセット管理" onClose={() => setPresetDialog(null)}><nav className="menu-items">
      <button disabled={!hasEntries} onClick={() => setPresetDialog('create')}>プリセット作成<Icon name="right" /></button>
      <button onClick={() => setPresetDialog('load')}>プリセット読み込み<Icon name="right" /></button>
      <button onClick={() => { setPresetDialog(null); setManager('presets'); }}>プリセットの編集<Icon name="right" /></button>
    </nav></Modal>}
    {presetDialog === 'load' && data && selected && <PresetLoad data={data} hasEntries={hasEntries} onCancel={() => setPresetDialog(null)}
      onApply={async (preset, mode) => {
        const result = applyPreset(saver.data!, selected, preset.id, mode);
        await commitData(result.data); setPresetDialog(null);
        setCopyNotice(result.skipped ? `${result.added}件追加しました。${result.skipped}件は同じ時刻があるため飛ばしました` : `「${preset.name}」を読み込みました`);
      }} />}
    {presetEditor && data && presetView && <EntryEditor key={presetEditor.entry.id} state={presetEditor} data={data} onCancel={() => setPresetEditor(null)}
      deleteBlocked={presetView.entries.length <= 1 ? LAST_PRESET_ENTRY : undefined}
      onSave={async (entry, created) => {
        let next = saver.data!;
        for (const option of created) next = saveOption(next, option);
        const entries = upsertEntry(presetView.entries, next.titles, entry);
        await commitPreset(setPresetEntries(next, presetView.id, entries), entries); setPresetEditor(null);
      }} onDelete={async () => {
        const entries = presetView.entries.filter(e => e.id !== presetEditor.entry.id);
        await commitPreset(setPresetEntries(saver.data!, presetView.id, entries), entries); setPresetEditor(null);
      }} />}
    {presetAction?.kind === 'rename' && <PresetRename preset={presetAction.preset} onCancel={() => setPresetAction(null)} onSave={async name => {
      await commitData(renamePreset(saver.data!, presetAction.preset.id, name)); setPresetAction(null);
    }} />}
    {presetAction?.kind === 'remove' && <PresetDelete preset={presetAction.preset} onCancel={() => setPresetAction(null)} onConfirm={async () => {
      const id = presetAction.preset.id;
      await commitData(removePreset(saver.data!, id)); setPresetAction(null);
      if (presetViewRef.current?.id === id) { setPresetView(null); setPresetEditor(null); }
    }} />}
    {copyNotice && <div className="copy-notice" role="status">{copyNotice}</div>}
  </main>;
}
