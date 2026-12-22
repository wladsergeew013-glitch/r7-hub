'use strict';
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
process.chdir(path.resolve(__dirname,'..'));
if (require('../package.json').version!==require('../plugin/config.json').version) throw Error('Version mismatch');
fs.mkdirSync('dist',{recursive:true});
const dir=fs.mkdtempSync('dist/build-');
for (const name of ['config.json','index.html','layout.js','hub.js','packages.js','style.css','icon.png','icon@2x.png','NOTICE.txt']) {
  fs.copyFileSync('plugin/'+name,dir+'/'+name);
}
fs.copyFileSync('LICENSE',dir+'/LICENSE');
fs.copyFileSync('node_modules/@zip.js/zip.js/dist/zip.min.js',dir+'/zip.js');
fs.copyFileSync('node_modules/@zip.js/zip.js/LICENSE',dir+'/zip-LICENSE.txt');
const archive = path.resolve('dist/R7-Hub.plugin');
fs.rmSync(archive,{force:true});
execFileSync('zip',['-q','-X','-r',archive,'.'], {cwd:dir,stdio:'inherit'});
fs.rmSync('dist/hub',{force:true,recursive:true});
fs.renameSync(dir,'dist/hub');
const installer = path.resolve('plugin', path.basename(archive));
fs.copyFileSync(archive, installer);
console.log(installer);
