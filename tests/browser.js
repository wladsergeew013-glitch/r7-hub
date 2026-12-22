'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const {ZipWriter,Uint8ArrayWriter,TextReader}=require('@zip.js/zip.js');

async function fixture(id,version='1.0.0',access='isolated') {
  const zip=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false});
  const guid='asc.{12345678-0000-0000-0000-00000000000'+(id==='demo'?1:2)+'}';
  await zip.add('config.json',new TextReader(JSON.stringify({name:id,guid,version,variations:[{url:'index.html'}]})));
  await zip.add('hub.json',new TextReader(JSON.stringify({id,api:1,description:'Test module',access})));
  await zip.add('index.html',new TextReader('<!doctype html><button onclick="this.textContent=42">hello</button>'));
  return {name:id+'.plugin',buffer:Buffer.from(await zip.close()),mimeType:'application/zip'};
}
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium-browser'});
  try {
    const page=await browser.newPage({viewport:{width:259,height:515}});
    page.setDefaultTimeout(7500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
    await page.goto(pathToFileURL('dist/hub/index.html').href);
    const click=selector=>page.locator(selector).click();
    const card=id=>page.locator('[data-id="'+id+'"]');
    const attach=file=>page.setInputFiles('#file',file);
    async function install(file){
      await attach(file);
      await click('#confirm');
      await page.waitForFunction(()=>!pending);
    }
    const status=text=>page.locator('#status').filter({hasText:text}).waitFor();
    await page.waitForSelector('#empty');
    await attach({name:'bad.plugin',buffer:Buffer.from('bad'),mimeType:'application/zip'});
    await status('Не удалось');
    const one=await fixture('demo');
    await attach(one);
    await click('#cancel');
    assert.equal(await page.locator('.card').count(),0);
    await install(one);
    await install(await fixture('extra'));
    await attach(one);
    await status('Уже установлена');
    await click('#manage');
    const act=(id,name)=>card(id).getByRole('button',{name,exact:true}).click();
    await act('extra','Выше');
    await page.waitForSelector('#list article:first-child[data-id=extra]');
    await act('demo','Отключить');
    await card('demo').getByText('Включить').waitFor();
    await page.reload();
    await page.waitForSelector('[data-id=demo] .open:disabled');
    assert.equal(await page.locator('#list article').first().getAttribute('data-id'),'extra');
    await click('#manage');
    await act('demo','Включить');
    await card('demo').getByText('Отключить').waitFor();
    await act('demo','Обновить');
    await attach(await fixture('extra','2.0.0'));
    await status('Выбран другой');
    await act('demo','Обновить');
    await install(await fixture('demo','1.1.0'));
    await card('demo').getByText('v1.1.0').waitFor();
    await click('#manage');
    await card('demo').locator('.open').click();
    const child=page.frameLocator('iframe');
    await child.locator('button').click();
    assert.equal(await child.locator('button').evaluate(()=>{
      try {return !!parent.document} catch {return false}
    }),false);
    await click('#back');
    await card('extra').locator('.open').click();
    await click('#cancel');
    await card('demo').locator('.open').click();
    await child.getByText('42').waitFor();
    await click('#back');
    await click('#manage');
    await act('demo','Удалить');
    await click('#cancel');
    await act('demo','Удалить');
    await click('#confirm');
    await card('demo').waitFor({state:'detached'});
    await page.reload();
    await card('extra').waitFor();
    assert.equal(await card('demo').count(),0);
    console.log('OK: import, validation, version, order, disable, persistence, isolation, resume and removal');
    for (const file of process.argv.slice(2)) {
      await install(file);
      const id=require('node:path').basename(file,'.plugin');
      await card(id).locator('.open').click();
      if(id==='r7-arcade'){
        await child.locator('[data-tab=game]').click();
        await child.locator('#play').click();
        await child.locator('#hud').waitFor();
        await click('#back');
        await card(id).locator('.open').click();
        await child.getByText('Продолжить',{exact:true}).first().waitFor();
      } else if(id==='r7-graphics'){
        await child.locator('#test').click();
        await child.locator('#rows td').first().waitFor();
      } else await child.locator('body').waitFor();
      await click('#close');
      await page.waitForSelector('#catalog');
      console.log('OK: '+id);
    }
    assert.deepEqual(errors,[]);
    await require('./updates')(browser,fixture);
    await require('./desktop')(browser,fixture,process.argv.slice(2).find(name=>name.endsWith('r7-arcade.plugin')));
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
