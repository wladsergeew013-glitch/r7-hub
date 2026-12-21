'use strict';
// Support the original, unmodified idgames shareware installer only.
// Reassemble its two floppy segments in RAM. The installer runs inside DOSBox.
async function openShareware(data) {
  const invalid='Нужен оригинальный архив doom19s.zip версии 1.9 из idgames.';
  const expected='cacf0142b31ca1af00796b4a0339e07992ac5f21bc3f81e7532fe1b5e1b486e6';
  if(!window.crypto?.subtle)throw Error('Для проверки архива нужен Web Crypto. Можно выбрать EXE и WAD вместе.');
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==expected)throw Error(invalid);
  const reader=new zip.ZipReader(new zip.Uint8ArrayReader(data),{useWebWorkers:false,checkSignature:true});
  try {
    const entries=await reader.getEntries();
    const parts=[];
    for(const name of ['DOOMS_19.1','DOOMS_19.2']) {
      const file=entries.find(e=>e.filename===name);
      if(!file)throw Error(invalid);
      parts.push(await file.getData(new zip.Uint8ArrayWriter()));
    }
    const installer=new Uint8Array(await new Blob(parts).arrayBuffer());
    return {exe:'DOOM.EXE',install:true,files:[['DOOMS_19.EXE',installer]]};
  } finally {await reader.close()}
}
