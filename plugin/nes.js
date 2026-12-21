function startNES(canvas,data) {
  canvas.width=256;canvas.height=240;
  const ctx=canvas.getContext('2d',{alpha:false});
  const image=ctx.createImageData(256,240);
  const buffer=new Uint32Array(image.data.buffer);
  const keys=['KeyX','KeyZ','ShiftLeft','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
  const audio=window.AudioContext?new AudioContext():null;
  const samples=new Float32Array(8192);
  let read=0,write=0,node,frame;
  const nes=new jsnes.NES({
    sampleRate:audio?audio.sampleRate:48000,
    onFrame(pixels){
      for(let i=0;i<buffer.length;i++) buffer[i]=0xff000000|pixels[i];
      ctx.putImageData(image,0,0);
    },
    onAudioSample(l,r){
      samples[write++ & 8191]=(l+r)*.25;
      if(write-read>4096) read=write-4096;
    }
  });
  function input(e){
    const button=keys.indexOf(e.code);
    if(button<0)return;
    e.preventDefault();
    if(e.type==='keydown'){
      if(audio && audio.state==='suspended')audio.resume();
      nes.buttonDown(1,button);
    } else nes.buttonUp(1,button);
  }
  function release(){keys.forEach((_,i)=>nes.buttonUp(1,i))}
  function dispose(){
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown',input);
    window.removeEventListener('keyup',input);
    window.removeEventListener('blur',release);
    if(node)node.disconnect();
    if(audio)audio.close();
  }
  let previous=performance.now();
  function tick(now){
    previous=Math.max(previous,now-66);
    try {
      while(now-previous>=1000/60){nes.frame();previous+=1000/60}
      frame=requestAnimationFrame(tick);
    } catch {stopEmulator('Ошибка эмуляции. Проверьте совместимость картриджа с JSNES.')}
  }
  try {
    nes.loadROM(data);
    nes.frame();
    if(audio) {
      node=audio.createScriptProcessor(1024,0,1);
      node.onaudioprocess=e=>{
        const out=e.outputBuffer.getChannelData(0);
        for(let i=0;i<out.length;i++)out[i]=read<write?samples[read++ & 8191]:0;
      };
      node.connect(audio.destination);
    }
    window.addEventListener('keydown',input);
    window.addEventListener('keyup',input);
    window.addEventListener('blur',release);
    frame=requestAnimationFrame(tick);
    return dispose;
  } catch(e){dispose();throw Error('Не удалось запустить ROM. Проверьте формат iNES и поддержку маппера.')}
}
