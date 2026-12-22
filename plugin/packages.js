'use strict';

const MiB = 1024*1024;
function requireValue(test, message='Некорректный пакет R7 Hub.') {
  if (!test) throw new Error(message);
}

function newerVersion(version,current) {
  const next=version.split('.').map(Number);
  const prev=current.split('.').map(Number);
  const change=next.findIndex((v,i)=>v!==prev[i]);
  return change>=0 && next[change]>prev[change];
}

// Only the local, user-provisioned updates directory is a trusted update source.
// URLs inside packages never participate in resolving updates.
function readLocalUpdate(id) {
  const base=new URL(location.href);
  if(base.protocol!=='file:' || base.host || !/^[a-z][a-z0-9-]{1,63}$/.test(id)) return null;
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    const url=new URL('updates/'+id+'.plugin',base);
    xhr.open('GET',url.href);
    xhr.responseType='arraybuffer';
    xhr.timeout=3000;
    xhr.onprogress=e=>{
      if(e.total>16*MiB || e.loaded>16*MiB) {
        reject(Error('Пакет больше 16 МБ.'));
        xhr.abort();
      }
    };
    xhr.onload=()=>resolve(xhr.response && (xhr.status===0 || xhr.status===200)?
      new Uint8Array(xhr.response):null);
    xhr.onerror=xhr.ontimeout=()=>resolve(null);
    xhr.send();
  });
}

// Read only known entries into bounded memory. Never unpack to the filesystem.
async function readPackage(bytes,currentVersion) {
  requireValue(bytes.byteLength>0 && bytes.byteLength<=16*MiB, 'Выберите файл .plugin до 16 МБ.');
  const reader = new zip.ZipReader(new zip.Uint8ArrayReader(bytes),{useWebWorkers:false,checkSignature:true});
  try {
    const files = new Map();
    for await (const entry of reader.getEntriesGenerator()) {
      requireValue(files.size<64 && !entry.encrypted && !files.has(entry.filename));
      files.set(entry.filename,entry);
    }
    requireValue(files.has('hub.json'),'Нет hub.json. Нужен плагин с поддержкой R7 Hub.');
    async function read(name,limit=16384) {
      const file = files.get(name);
      requireValue(file && !file.directory && file.uncompressedSize>0 && file.uncompressedSize<=limit);
      const data = new Uint8Array(file.uncompressedSize);
      let offset = 0;
      await file.getData(new WritableStream({write(chunk){
        requireValue(offset+chunk.length<=data.length);
        data.set(chunk,offset);
        offset+=chunk.length;
      }}));
      requireValue(offset===data.length);
      return new TextDecoder('utf-8',{fatal:true}).decode(data);
    }
    const {id, api, access, description, layout} = JSON.parse(await read('hub.json'));
    const {name, guid, version, variations} = JSON.parse(await read('config.json'));
    requireValue(api===1 && ['isolated','editor'].includes(access),'Эта версия формата не поддерживается.');
    requireValue(typeof id==='string' && /^[a-z][a-z0-9-]{1,63}$/.test(id) && id!=='r7-hub');
    requireValue(typeof guid==='string' && /^asc\.\{[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\}$/i.test(guid));
    requireValue(typeof version==='string' && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version));
    for (const field of [name,description]) {
      requireValue(typeof field==='string' && field.trim() && field.length<=100 && !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(field));
    }
    requireValue(variations?.[0]?.url==='index.html');
    // Avoid inflating a large HTML payload for an unchanged or older version.
    if (currentVersion && !newerVersion(version,currentVersion)) return null;
    const html = await read('index.html',24*MiB);
    requireValue(/<!doctype html>/i.test(html));
    return {html, meta:{id,name,guid:guid.toUpperCase(),version,access,description,ownLayout:access==='editor' && layout!=='host'}};
  } finally {await reader.close()}
}

async function openLibrary() {
  const db = await new Promise((resolve,reject)=>{
    const req = indexedDB.open('r7-hub-library-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('library');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  const read = ()=>new Promise((resolve,reject)=>{
    const req=db.transaction('library').objectStore('library').get('catalog');
    req.onsuccess=()=>resolve(req.result || {revision:0,items:[]});
    req.onerror=()=>reject(req.error);
  });
  // Reject stale edits from another editor window instead of overwriting them.
  const save = (revision,items)=>new Promise((resolve,reject)=>{
    const tx=db.transaction('library','readwrite');
    const store=tx.objectStore('library');
    const req=store.get('catalog');
    req.onsuccess=()=>{
      if ((req.result?.revision || 0)!==revision) return tx.abort();
      store.put({revision:revision+1,items},'catalog');
    };
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(new Error(tx.error ? 'Не удалось сохранить. Проверьте свободное место.' :
      'Список изменился в другом окне. Обновили его, повторите действие.'));
  });
  return {read,save};
}
