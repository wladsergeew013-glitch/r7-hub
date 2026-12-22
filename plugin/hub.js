'use strict';

const $ = id=>document.getElementById(id);
const panel = desktopPanel(window);
let library, state, active, managing=false, pending=false, floating=false;
const list = $('list');

function report(message='') {
  $('status').textContent=message;
  $('status').hidden=!message;
}

function ask(title,details,action,warning='') {
  const prior=document.activeElement;
  $('question').textContent=title;
  $('details').textContent=details;
  $('warning').textContent=warning;
  $('confirm').textContent=action;
  $('shade').hidden=false;
  $('catalog').inert=$('workspace').inert=true;
  $('cancel').focus();
  return new Promise(resolve=>{
    function done(value) {
      $('shade').hidden=true;
      $('catalog').inert=$('workspace').inert=false;
      $('cancel').onclick=$('confirm').onclick=null;
      prior?.focus();
      resolve(value);
    }
    $('cancel').onclick=()=>done(false);
    $('confirm').onclick=()=>done(true);
  });
}

async function task(fn) {
  if (pending) return;
  pending=true;
  report();
  try {await fn()} catch(e) {report(e.message || 'Ошибка R7 Hub.')}
  finally {pending=false}
}

function showToolTitle() {
  $('bar').hidden=!!panel?.caption(active.name, shutdown, fold,
    active.ownLayout ? null : toggleMode, floating);
}
function resize() {
  $('float').hidden=$('foldHub').hidden=$('foldApp').hidden=!panel;
  $('float').textContent=floating?'Панель':'Окно';
  panel?.apply(floating?'window':'panel');
}

// Hide the existing iframe, preserving the running session and any unsaved state.
function fold() {
  if (!panel || pending || !$('shade').hidden) return;
  if (!$('workspace').hidden) hook('suspend');
  document.body.classList.add('collapsed');
  panel.apply('folded');
  $('restore').querySelector('b').textContent=$('workspace').hidden?'R7 HUB':active.name;
  $('restore').hidden=false;
  $('restore').focus({preventScroll:true});
}
function restore() {
  $('restore').hidden=true;
  document.body.classList.remove('collapsed');
  if (!$('workspace').hidden && active?.ownLayout) {
    panel.apply('panel');
    hook('resume');
  } else {
    resize();
    if (!$('workspace').hidden) hook('resume');
  }
  if (!$('workspace').hidden) active.frame.focus();
  else $('foldHub').focus({preventScroll:true});
}
$('foldHub').onclick=$('foldApp').onclick=fold;
$('restore').onclick=restore;

function node(tag,text,cls='') {
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=cls;
  return el;
}

function render() {
  const {items}=state;
  if (!items.length) managing=false;
  $('manage').hidden=!items.length;
  $('manage').textContent=managing?'Готово':'Управление';
  $('add').disabled=false;
  $('empty').hidden=!!items.length;
  $('heading').textContent=managing?'Настройки':'Мои плагины';
  list.replaceChildren();
  items.forEach((item,i)=>{
    const {id,name,version,description,enabled}=item;
    const card=node('article','','card');
    card.dataset.id=id;
    const row=node('div','','row');
    row.append(node('b',name),node('small','v'+version));
    const text=node('p',description);
    if (!managing) {
      const open=node('button','','open');
      open.disabled=!enabled;
      open.append(row,text,node('span',!enabled?'Отключён':active?.id===id?'Продолжить ›':'Запустить ›','launch'));
      open.onclick=()=>task(()=>launch(item));
      card.append(open);
    } else {
      card.append(row,text);
      const group=node('div','','actions');
      function action(label,fn,disabled=false,title=label,cls='') {
        const button=node('button',label,cls);
        button.title=title;
        button.setAttribute('aria-label',title);
        button.disabled=disabled;
        button.onclick=()=>task(fn);
        group.append(button);
      }
      function move(to) {
        const copy=items.slice();
        copy.splice(to,0,...copy.splice(i,1));
        return commit(copy);
      }
      action('↑',()=>move(i-1),i===0,'Выше');
      action('↓',()=>move(i+1),i===items.length-1,'Ниже');
      action(enabled?'Отключить':'Включить',async()=>{
        if (await allowChange(id)) await commit(items.map(t=>t.id===id?{...t,enabled:!enabled}:t),id);
      });
      action('Обновить',()=>choose(id));
      if (location.protocol==='file:') {
        action(item.autoUpdate===false?'Включить автообновление':'Отключить автообновление',
          ()=>commit(items.map(t=>t.id===id?{...t,autoUpdate:t.autoUpdate===false}:t)));
      }
      action('Удалить',async()=>{
        if (await ask('Удалить '+name+'?','Пакет будет удалён из Hub. Исходный файл останется на диске.','Удалить',
          active?.id===id?'Текущая сессия завершится.':'')) await commit(items.filter(t=>t.id!==id),id);
      },false,'Удалить','danger');
      card.append(group);
    }
    list.append(card);
  });
}

async function commit(items,stopId) {
  try {
    await library.save(state.revision,items);
    state={revision:state.revision+1,items};
    if (active && stopId===active.id) shutdown();
  } catch(e) {
    state=await library.read();
    throw e;
  } finally {render()}
}

let updateId;
function choose(id) {
  updateId=id;
  $('file').value='';
  $('file').click();
}
async function install(file) {
  requireValue(file.size<=16*MiB && /\.plugin$/i.test(file.name),'Выберите совместимый файл .plugin до 16 МБ.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  let meta;
  try {({meta}=await readPackage(bytes))}
  catch(e) {throw Error(/^[А-ЯЁ]/.test(e.message)?e.message:'Не удалось прочитать пакет .plugin.')}
  const {name,id,guid,version,description,access}=meta;
  const items=state.items;
  const old=items.find(t=>t.id===id);
  requireValue(!updateId || (old && updateId===id),'Выбран другой плагин. Проверьте файл.');
  requireValue(!items.some(t=>t.guid===guid && t.id!==id) && (!old || old.guid===guid),'Конфликт идентификаторов плагинов.');
  if (old) {
    requireValue(newerVersion(version,old.version),'Уже установлена эта или более новая версия.');
  }
  const action=old?'Обновить':'Установить';
  const warning=access==='editor'?'Полный доступ к редактору и документу. Устанавливайте только пакеты из доверенного источника.':
    'Изолированный запуск без прямого доступа к редактору. Проверьте источник файла.';
  const info=name+' · '+(old?old.version+' → ':'')+version+'\n'+description+'\n'+id;
  if (!await ask(action+' плагин?',info,action,warning)) return;
  if (!await allowChange(id)) return;
  const item={...meta,enabled:old?.enabled??true,autoUpdate:old?.autoUpdate??true,bytes};
  await commit(old?items.map(t=>t.id===id?item:t):[...items,item],id);
  report(name+(old?' обновлён':' установлен')+' · '+version);
}

// Apply only upgrades of previously installed packages, without changing user
// preferences or restarting an open tool. A missing source leaves the cache usable.
async function updateInstalled(onlyId) {
  if (location.protocol!=='file:') return;
  const items=state.items.slice(), updated=[], messages=[];
  for (const [i,item] of items.entries()) {
    if ((onlyId && item.id!==onlyId) || item.autoUpdate===false || active?.id===item.id) continue;
    try {
      const bytes=await readLocalUpdate(item.id);
      if (!bytes) continue;
      const next=await readPackage(bytes,item.version);
      if (!next) continue;
      const {meta}=next;
      requireValue(meta.id===item.id && meta.guid===item.guid);
      if (meta.access!==item.access) {
        messages.push(item.name+' запрашивает изменение доступа. Обновите вручную через «Управление».');
        continue;
      }
      items[i]={...item,...meta,bytes};
      updated.push(meta.name+' '+meta.version);
    } catch {
      messages.push('Не удалось проверить обновление «'+item.name+'». Сохранена текущая версия.');
    }
  }
  if (updated.length) {
    await commit(items);
    messages.unshift('Обновлено · '+updated.join(', '));
  }
  if (messages.length) report(messages.join(' '));
}

function hook(method) {
  if (active?.access==='editor') {
    try {active.frame.contentWindow.R7Tool?.[method]?.()} catch(e) {console.error(e)}
  }
}
function home() {
  hook('suspend');
  $('workspace').hidden=true;
  $('catalog').hidden=false;
  panel?.caption();
  resize();
  render();
}
function shutdown() {
  hook('dispose');
  active?.frame.remove();
  active=null;
  home();
}
async function allowChange(id) {
  return active?.id!==id || ask('Закрыть '+active.name+'?','Текущая сессия завершится. Несохранённые данные будут потеряны.','Закрыть');
}
async function launch(item) {
  if (!item.enabled) return;
  const resume=active?.id===item.id;
  if (!resume) {
    // Another editor may have updated the catalog since this window opened.
    const latest=await library.read();
    if (latest.revision!==state.revision) {
      state=latest;
      render();
    }
    await updateInstalled(item.id);
    item=state.items.find(t=>t.id===item.id && t.guid===item.guid);
    if (!item?.enabled) return;
    const {html,meta}=await readPackage(item.bytes);
    requireValue(meta.id===item.id && meta.guid===item.guid && meta.access===item.access && meta.version===item.version);
    if (active) {
      if (!await allowChange(active.id)) return;
      shutdown();
    }
    const frame=document.createElement('iframe');
    frame.name='r7-hub-tool';
    frame.title=item.name;
    if (item.access==='isolated') frame.setAttribute('sandbox','allow-scripts');
    frame.srcdoc=html;
    active={...meta,frame};
  }
  $('catalog').hidden=true;
  $('workspace').hidden=false;
  showToolTitle();
  $('activeTitle').textContent=active.name;
  $('foldApp').textContent=item.access==='editor'?'Свернуть всё':'Свернуть';
  if (active.ownLayout) panel?.apply('panel');
  if (resume) hook('resume');
  else $('stage').append(active.frame);
  active.frame.focus();
}
window.addEventListener('message',e=>{
  if (active?.access==='editor' && e.source===active.frame.contentWindow && typeof e.data?.r7Fold==='boolean') {
    if (e.data.r7Fold) $('bar').hidden=true;
    else if (!$('workspace').hidden) showToolTitle();
  }
});
$('file').onchange=e=>{const file=e.target.files[0];if(file)task(()=>install(file))};
$('add').onclick=()=>{if(!pending) choose()};
$('manage').onclick=()=>{if(!pending){managing=!managing;report();render()}};
$('back').onclick=()=>task(home);
$('close').onclick=shutdown;
function toggleMode() {
  floating=!floating;
  try {localStorage.setItem('r7-hub.window',String(floating))} catch {}
  resize();
  if (!$('workspace').hidden) showToolTitle();
}
$('float').onclick=toggleMode;
window.addEventListener('keydown',e=>{if(e.key==='Escape' && !$('shade').hidden) $('cancel').click()});
if (window.Asc?.plugin) {
  Asc.plugin.init=()=>window.focus();
  Asc.plugin.button=()=>Asc.plugin.executeCommand('close','');
}
try {floating=localStorage.getItem('r7-hub.window')==='true'} catch {}
resize();
task(async()=>{
  try {library=await openLibrary();state=await library.read()}
  catch {throw Error('Не удалось открыть хранилище IndexedDB в профиле редактора.')}
  await updateInstalled();
  render();
});
