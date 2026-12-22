'use strict';
const $=id=>document.getElementById(id);
const keys=new Set(), canvas=$('scene'), draw=Sector.renderer(canvas,640,360);
let mode,lab,game=Sector.fresh(),playing=false,previous,raf,context,dispose,session=0;
const sheet=createSheetScreen(window,{
  dock:$('dock'),address:$('address'),warning:$('sheetWarning'),
  move:$('move'),end:$('end'),sizes:document.querySelectorAll('#sizes button')
});
const layout=createLayout(window,sheet);
let hub;
function project(screen,actions) {
  $('dockTitle').textContent={dos:'DOSBox',nes:'NES',game:'Сектор 7'}[mode];
  sheet.start(screen,actions);
}
function projectEmulator(screen) {
  project(screen,{
    focus:()=>{screen.ownerDocument.defaultView.focus();screen.focus()},
    endLabel:'Завершить игру',end:()=>stopEmulator()
  });
}
const hints={
  game:[['WASD','Движение'],['← →','Поворот'],['Пробел','Огонь'],['M','Карта'],['P','Пауза']],
  dos:[['↑ ↓ ← →','Движение'],['Ctrl','Огонь'],['Пробел','Действие'],['Esc','Меню']],
  nes:[['↑ ↓ ← →','Движение'],['Z','B'],['X','A'],['Enter','Start'],['Shift','Select']],
  bench:[['FPS','Среднее за этап'],['p95','95% кадров быстрее этого времени']]
};
function sound(from,to,length) {
  if(!context)return;
  const osc=context.createOscillator(),gain=context.createGain(),now=context.currentTime;
  osc.type='sawtooth';
  osc.frequency.setValueAtTime(from,now);
  osc.frequency.exponentialRampToValueAtTime(to,now+length);
  gain.gain.setValueAtTime(.08,now);
  gain.gain.exponentialRampToValueAtTime(.001,now+length);
  osc.connect(gain);gain.connect(context.destination);
  osc.start();osc.stop(now+length);
}
function pause(outcome='Пауза') {
  if(!playing)return;
  playing=false;
  if(outcome==='Пауза' && sheet.attached()) $('end').textContent='Продолжить';
  else sheet.stop();
  cancelAnimationFrame(raf);
  keys.clear();
  $('intro').hidden=false;
  $('hud').hidden=true;
  $('title').textContent=outcome;
  $('tag').textContent='СЕКТОР 7';
  $('mission').textContent='Уничтожено дронов — '+(7-game.bots.length)+' из 7';
  hub?.refresh();
  $('play').textContent=outcome==='Пауза'?'Продолжить':'Сыграть снова';
  $('status').textContent='640×360';
}
function start() {
  if(playing)return;
  if(!game.hp || !game.bots.length)game=Sector.fresh();
  if(!context && window.AudioContext)context=new AudioContext();
  if(context)context.resume();
  playing=true;
  $('intro').hidden=true;
  $('hud').hidden=false;
  canvas.focus();
  if(sheet.attached()) $('end').textContent='Пауза';
  else project(canvas,{
    focus:()=>{window.focus();canvas.focus()},
    endLabel:'Пауза',end:()=>playing?pause():start(),
    fire:on=>{
      if(!playing && on)start();
      else if(on)keys.add('Space');
      else keys.delete('Space');
    },
    turn:dx=>{if(playing)game.a+=dx*.004},
    hud:ctx=>{
      ctx.fillStyle='#08101cde';
      ctx.fillRect(8,8,183,28);
      ctx.font='bold 15px monospace';
      ctx.fillStyle='#c1fc51';
      ctx.fillText('✚ '+game.hp,16,27);
      ctx.fillStyle='white';
      ctx.fillText('ДРОНЫ '+(7-game.bots.length)+'/7',90,27);
      if(!playing){
        ctx.fillStyle='#06101aca';
        ctx.fillRect(0,0,640,360);
        ctx.fillStyle='white';
        ctx.font='bold 30px Arial';
        ctx.fillText('Пауза',272,172);
        ctx.font='16px Arial';
        ctx.fillText('Щёлкните для продолжения',218,202);
      }
    }
  });
  let stamp=previous=performance.now(),frames=0;
  function tick(now){
    const dt=Math.max(0,Math.min(.05,(now-previous)/1000));
    previous=now;
    Sector.update(game,keys,dt,sound);
    draw(game,true);
    if(keys.has('KeyM'))Sector.radar(canvas,game);
    $('health').textContent=game.hp;
    $('score').textContent='ДРОНЫ  '+(7-game.bots.length)+' / 7';
    frames++;
    if(now-stamp>=650){
      $('status').textContent=Math.round(1000*frames/(now-stamp))+' FPS';
      frames=0;stamp=now;
    }
    if(!game.hp || !game.bots.length)return pause(game.hp?'Победа':'Поражение');
    raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
}
$('play').onclick=start;
$('pause').onclick=()=>pause();
window.addEventListener('blur',()=>pause());
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('keydown',e=>{
  if(mode!=='game' || !$('hub').hidden)return;
  if(e.code==='KeyP' && !e.repeat){playing?pause():start();return}
  if(!playing || !['KeyW','KeyS','KeyA','KeyD','KeyM','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code))return;
  e.preventDefault();keys.add(e.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
canvas.onpointerdown=e=>{if(playing&&e.button===0)keys.add('Space')};
window.addEventListener('pointerup',()=>keys.delete('Space'));
canvas.onpointermove=e=>{if(playing&&e.pointerType==='mouse')game.a+=e.movementX*.004};
function stopEmulator(error='') {
  sheet.stop();
  session++;
  if(dispose)dispose();
  dispose=null;
  $('screen').textContent='';
  $('running').hidden=true;
  $('picker').hidden=false;
  $('files').value='';
  $('error').textContent=error;
  $('status').textContent='Локально';
  layout.refresh();
  hub?.refresh();
}
function runDOS(game) {
  const frame=document.createElement('iframe');
  frame.title='DOSBox';
  frame.src='dos.html';
  const timer=setTimeout(()=>stopEmulator('DOSBox не запустился. Проверьте поддержку WebAssembly.'),15000);
  function message(e) {
    if(e.source!==frame.contentWindow||!e.data)return;
    switch(e.data.arcade){
      case 'ready':frame.contentWindow.postMessage({game},'*');break;
      case 'started':
        clearTimeout(timer);
        frame.focus();
        $('status').textContent='DOSBox';
        projectEmulator(frame.contentDocument?.querySelector('canvas'));
        break;
      case 'error':stopEmulator('Не удалось запустить DOSBox. Проверьте файлы и поддержку WebAssembly.');break;
      case 'exit':stopEmulator();break;
    }
  }
  window.addEventListener('message',message);
  $('screen').append(frame);
  return ()=>{clearTimeout(timer);window.removeEventListener('message',message)};
}
async function loadFiles(selected) {
  const id=++session;
  try {
    if(!selected.length)return;
    if(selected.length>128)throw Error('Выберите до 128 файлов.');
    if(selected.reduce((n,f)=>n+f.size,0)>64*1024*1024)throw Error('Общий размер файлов превышает 64 МБ.');
    const files=await Promise.all(selected.map(async f=>[f.name.toUpperCase(),new Uint8Array(await f.arrayBuffer())]));
    if(id!==session)return;
    $('running').hidden=false;$('picker').hidden=true;
    layout.refresh();hub?.refresh();
    if(mode==='nes'){
      const [name,data]=files[0];
      if(!name.endsWith('.NES')||data.length<16||data[0]!==78||data[1]!==69||data[2]!==83||data[3]!==26)
        throw Error('Выберите картридж .nes с заголовком iNES.');
      const screen=document.createElement('canvas');
      $('screen').append(screen);
      screen.tabIndex=0;
      dispose=startNES(screen,data);
      projectEmulator(screen);
      $('status').textContent='JSNES';
    } else {
      if(files.length===1 && files[0][0].endsWith('.ZIP')) {
        $('status').textContent='Проверка…';
        const game=await openShareware(files[0][1]);
        if(id!==session)return;
        $('status').textContent='Запуск…';
        dispose=runDOS(game);
        return;
      }
      const names=files.map(([name])=>name);
      if(names.some(n=>!/^[A-Z0-9_-]{1,8}\.[A-Z0-9]{1,3}$/.test(n))||new Set(names).size!==names.length)
        throw Error('Используйте уникальные имена DOS в формате 8.3, например DOOM.EXE и DOOM.WAD. После загрузки щёлкните по игре для управления.');
      const programs=names.filter(n=>/\.(EXE|COM)$/.test(n));
      if(programs.length!==1)throw Error('Выберите один исполняемый файл DOS (.exe или .com) вместе с данными игры.');
      const exe=programs[0];
      if(/^DOOM2?\.EXE$/.test(exe)&&!names.some(n=>n.endsWith('.WAD')))
        throw Error('Выберите EXE и WAD одновременно.');
      $('status').textContent='Загрузка…';
      dispose=runDOS({exe,files});
    }
  } catch(e){if(id===session)stopEmulator(e.message)}
}
$('files').onchange=e=>loadFiles(Array.from(e.target.files));
$('choose').onclick=()=>$('files').click();
$('stop').onclick=()=>stopEmulator();
function switchTab(tab) {
  if(mode===tab)return;
  pause();stopEmulator();
  mode=tab;
  document.querySelector('nav').hidden=tab==='bench';
  document.querySelector('#arcadeHeader strong').hidden=tab==='bench';
  for(const button of document.querySelectorAll('nav button'))
    button.setAttribute('aria-pressed',String(button.dataset.tab===tab));
  $('game').hidden=tab!=='game';
  $('bench').hidden=tab!=='bench';
  $('loader').hidden=tab==='game'||tab==='bench';
  $('tips').innerHTML=hints[tab].map(([key,text])=>'<span><kbd>'+key+'</kbd> '+text+'</span>').join('');
  if(tab==='game'){
    $('status').textContent='640×360';
    draw(game);
  } else if(tab==='bench'){
    $('status').textContent='FPS';
    if(!lab)lab=createLab($);
  } else {
    const dos=tab==='dos';
    $('system').textContent=dos?'DOSBOX  /  WASM':'JSNES  /  8-БИТ';
    $('loadTitle').textContent=dos?'Doom 1.9':'Картридж NES';
    $('hint').textContent=dos?'Выберите doom19s.zip без распаковки. Для установленной игры выделите EXE и WAD вместе.':'Выберите свой образ картриджа в формате iNES (.nes). Для запуска игры нажмите Enter.';
    $('choose').textContent=dos?'Открыть архив или файлы':'Выбрать ROM';
    $('files').multiple=dos;
    $('files').accept=dos?'':'.nes';
  }
}
for(const button of document.querySelectorAll('nav button'))button.onclick=()=>switchTab(button.dataset.tab);
