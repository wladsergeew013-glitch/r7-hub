'use strict';
// Link only explicitly selected, trusted local builds. Nothing is installed by this script.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {guid}=require('../plugin/config.json');
const profile=process.env.XDG_DATA_HOME || path.join(os.homedir(),'.local/share');
const hub=path.join(profile,'r7-office/editors/sdkjs-plugins',guid.slice(4));
const updates=path.join(hub,'updates');
const ids=process.argv.slice(2);
if(!ids.length) throw Error('Укажите ID локальных плагинов для подключения.');
if(!fs.existsSync(path.join(hub,'config.json'))) throw Error('Установите R7 Hub в профиль Р7.');
if(!fs.existsSync(updates)) fs.mkdirSync(updates,{mode:0o700});
if(!fs.lstatSync(updates).isDirectory()) throw Error('Проверьте папку updates.');
for(const id of ids) {
  if(!/^[a-z][a-z0-9-]{1,63}$/.test(id)) throw Error('Некорректный ID.');
  const source=path.resolve(__dirname,'..','plugins',id,'plugin',id+'.plugin');
  if(!fs.statSync(source).isFile()) throw Error('Сначала соберите '+id);
  const target=path.join(updates,id+'.plugin');
  const current=fs.lstatSync(target,{throwIfNoEntry:false});
  if(!current) fs.symlinkSync(source,target);
  else if(!current.isSymbolicLink() || fs.readlinkSync(target)!==source)
    throw Error('Файл уже существует. Проверьте '+target);
  console.log(id+' → '+source);
}
