const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
process.chdir(root);
const out = 'dist/hub';
fs.mkdirSync('dist', {recursive:true});
const dir = fs.mkdtempSync('dist/build-');
fs.copyFileSync('LICENSE',path.join(dir,'LICENSE'));
// Only package plugin sources, never local game data or test fixtures.
const sources = {
  'plugin': ['index.html','config.json','style.css','hub.js','catalog.js','layout.js',
    'icon.png','icon@2x.png','NOTICE.txt','DOSBox-GPL-2.txt'],
  'plugins/r7-arcade': ['app.js','sheet.js','sector.js','dos.html','shareware.js','nes.js'],
  'plugins/graphics': ['bench.js']
};
for(const [folder,files] of Object.entries(sources)) {
  for(const file of files) fs.copyFileSync(path.join(folder,file),path.join(dir,file),fs.constants.COPYFILE_EXCL);
}
fs.copyFileSync('node_modules/@zip.js/zip.js/dist/zip.min.js',dir+'/zip.js');
fs.copyFileSync('node_modules/@zip.js/zip.js/LICENSE',dir+'/zip-LICENSE.txt');
const dos = 'node_modules/@rawrs/dosbox/dist/dosbox';
const nes = 'node_modules/jsnes/';
fs.copyFileSync(nes+'dist/jsnes.min.js',dir+'/jsnes.js');
fs.copyFileSync(nes+'LICENSE',dir+'/JSNES-LICENSE.txt');
// Keep DOSBox offline on file://, including hosts which block fetch(file:).
const wasm = fs.readFileSync(dos+'.wasm').toString('base64');
fs.writeFileSync(dir+'/dosbox.js',
  'const dosbox = {};\n(function(exports){\n' + fs.readFileSync(dos+'.cjs','utf8') +
  '\n})(dosbox);\nconst binaryURL = "data:application/wasm;base64,'+wasm+'";\n');
const archive = path.join(root,'dist/R7-Hub.plugin');
fs.rmSync(archive,{force:true});
execFileSync('zip',['-q','-X','-r',archive,'.'], {cwd:dir,stdio:'inherit'});
fs.rmSync(out,{force:true,recursive:true});
fs.renameSync(dir,out);
console.log(archive);
