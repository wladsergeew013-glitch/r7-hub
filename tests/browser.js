const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { cartridge, vga } = require('./samples');
async function check(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium-browser'});
  try {
    const page=await browser.newPage({viewport:{width:960,height:600}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
    page.setDefaultTimeout(8000);
    await page.goto(pathToFileURL('dist/hub/index.html').href);
    const click=selector=>page.locator(selector).click();
    const tab=name=>click('[data-tab='+name+']');
    const attach=(name,buffer)=>page.setInputFiles('#files',{name,buffer,mimeType:'application/octet-stream'});
    const config=require('../dist/hub/config.json').variations[0];
    assert.equal(config.isInsideMode,true);
    assert.equal(config.isModal,false);
    await page.setViewportSize({width:259,height:520});
    assert.equal(require('../dist/hub/config.json').name,'R7 Hub');
    assert.equal(await page.locator('#layout').isVisible(),false);
    await click('[data-tool=arcade]');
    await page.waitForSelector('[data-tab=dos][aria-pressed=true]');
    assert.equal(await page.evaluate(()=>document.querySelector('nav').scrollWidth<=innerWidth),true);
    await attach('doom19s.zip',Buffer.alloc(64));
    await page.waitForFunction(()=>$('error').textContent.includes('doom19s.zip'));
    const archive='games/doom19s.zip';
    if(require('node:fs').existsSync(archive)){
      await page.setInputFiles('#files',archive);
      await page.waitForFunction(()=>$('status').textContent==='DOSBox');
      const dos=page.frames().find(frame=>frame.url().endsWith('dos.html'));
      // The DOS installer starts in text mode. The game switches to 320x200 VGA.
      await dos.waitForFunction(()=>{
        const screen=document.querySelector('canvas');
        if(screen.width/screen.height!==1.6)return false;
        const copy=document.createElement('canvas').getContext('2d');
        copy.drawImage(screen,0,0,40,25);
        const pixels=copy.getImageData(0,0,40,25).data;
        return new Set(new Uint32Array(pixels.buffer)).size>80;
      },null,{timeout:60000,polling:500});
      await dos.locator('canvas').click();
      await page.keyboard.press('ArrowUp',{delay:200});
      assert.equal(await dos.evaluate(()=>!!document.pointerLockElement),false);
      await click('#stop');
      await page.waitForSelector('#picker');
      console.log('OK: Doom Shareware starts from the original ZIP');
    }
    await page.setViewportSize({width:960,height:600});
    await tab('game');
    await click('#play');
    await page.keyboard.down('m');
    await page.keyboard.down('w');
    await page.waitForFunction(()=>game.x>2.6);
    await page.keyboard.up('w');
    await page.keyboard.up('m');
    await page.keyboard.press('p');
    assert.equal(await page.textContent('#title'),'Пауза');
    assert.equal(await page.evaluate(()=>{
      const s=Sector.fresh();
      s.a=Math.atan2(.82,1.98);
      for(let i=0;i<14;i++)Sector.update(s,new Set(['Space']),.05,()=>{});
      return s.bots.length;
    }),6);
    await tab('nes');
    await attach('bad.nes',Buffer.alloc(32));
    await page.waitForFunction(()=>$('error').textContent.includes('iNES'));
    await attach('COLOR.nes',cartridge());
    await page.waitForFunction(()=>document.querySelector('#screen canvas')?.getContext('2d').getImageData(80,80,1,1).data[0]>100);
    await click('#stop');
    await tab('dos');
    await attach('DOOM.EXE',Buffer.alloc(4));
    await page.waitForFunction(()=>$('error').textContent.includes('WAD'));
    await attach('TEST.COM',vga());
    await page.waitForFunction(()=>$('status').textContent==='DOSBox');
    const frame=page.frames().find(f=>f.url().endsWith('dos.html'));
    const channel=n=>{
      const c=document.querySelector('#canvas');
      const copy=document.createElement('canvas').getContext('2d');
      copy.drawImage(c,0,0,1,1);
      const pixel=copy.getImageData(0,0,1,1).data;
      return pixel[n]>100 && pixel[1-n]<80;
    };
    await frame.waitForFunction(channel,0);
    await frame.locator('canvas').click();
    await page.keyboard.press('Enter',{delay:120});
    await frame.waitForFunction(channel,1);
    await click('#stop');
    await click('#home');
    await click('[data-tool=bench]');
    for(const value of ['cpu','gpu']) {
      if(value==='gpu'&&await page.locator('#backend option').last().isDisabled())continue;
      await page.selectOption('#backend',value);
      await click('#test');
      await page.waitForSelector('#rows td');
      await click('#test');
    }
    await click('#home');
    await click('[data-tool=arcade]');
    await tab('game');
    await click('#play');
    await page.waitForFunction(()=>playing);
    assert.deepEqual(errors,[]);
    console.log('OK: arena, controls, pause, NES, DOS VGA + keyboard, benchmarks, offline');
    await require('./sheet')(browser);
  } finally {await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
