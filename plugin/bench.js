function createLab($) {
  const button=$('test'),backend=$('backend'),target=$('target'),result=$('result');
  const gpu=document.createElement('canvas'),cpu=document.createElement('canvas');
  const gl=gpu.getContext('webgl',{antialias:false,alpha:false});
  const levels=[320,640,960,1280,1920,2560,3840];
  let raf,program,phase;
  const gpuMode=()=>backend.value==='gpu';
  function shader(type,source) {
    const obj=gl.createShader(type);
    gl.shaderSource(obj,source);
    gl.compileShader(obj);
    if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error('Ошибка компиляции шейдера');
    gl.attachShader(program,obj);
    gl.deleteShader(obj);
  }
  function setup() {
    program=gl.createProgram();
    shader(gl.VERTEX_SHADER,`
      attribute vec2 position;
      varying vec2 uv;
      void main(){uv=position;gl_Position=vec4(position,0.,1.);}`);
    shader(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec2 uv;
      uniform float phase;
      void main(){
        vec2 p=uv*vec2(1.7,1.);
        vec2 c=vec2(-.76,.14+.05*sin(phase));
        float n=0.;
        for(int i=0;i<64;i++){
          p=vec2(p.x*p.x-p.y*p.y,2.*p.x*p.y)+c;
          if(dot(p,p)>4.)break;
          n+=1.;
        }
        vec3 col=.52+.47*cos(vec3(.8,2.,3.8)+n*.28+phase);
        gl_FragColor=vec4(n==64.?vec3(.02,.05,.1):col,1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Ошибка программы WebGL');
    gl.useProgram(program);
    phase=gl.getUniformLocation(program,'phase');
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const pos=gl.getAttribLocation(program,'position');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  }
  function scene(w) {
    const h=w*9/16;
    if(gpuMode()){
      if(!program)setup();
      gpu.width=w;gpu.height=h;
      if(gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)throw Error('Недоступный размер буфера');
      gl.viewport(0,0,w,h);
      return time=>{
        if(gl.isContextLost())throw Error('Потерян контекст WebGL');
        gl.uniform1f(phase,time);
        gl.drawArrays(gl.TRIANGLES,0,3);
      };
    }
    const s=Sector.fresh(),render=Sector.renderer(cpu,w,h);
    return time=>{s.time=time;s.a=Math.sin(time*2)*.5;render(s,true)};
  }
  function stop(message) {
    cancelAnimationFrame(raf);
    raf=0;
    backend.disabled=target.disabled=false;
    button.textContent='Начать тест';
    result.textContent=message;
  }
  function prepare(){
    $('rows').textContent='';
    $('preview').replaceChildren(gpuMode()?gpu:cpu);
    stop('7 разрешений от 320 × 180 до 4K. Около 20 секунд.');
    try{scene(640)(0)}catch(e){stop(e.message)}
  }
  function run(){
    if(raf)return stop('Тест остановлен.');
    backend.disabled=target.disabled=true;
    button.textContent='Остановить';
    $('rows').textContent='';
    let best='',level=0;
    function next(){
      const w=levels[level],size=w+' × '+w*9/16;
      result.textContent='Этап '+(level+1)+' / 7  ·  '+size;
      let render,begin,previous,start;
      const samples=[];
      try{render=scene(w)}catch(e){return stop(e.message)}
      function tick(now){
        if(!begin)begin=now;
        if(now-begin>500){
          if(!start)start=now;
          if(previous)samples.push(now-previous);
          previous=now;
          if(now-start>=2200){
            samples.sort((a,b)=>a-b);
            const fps=1000*samples.length/(now-start),p95=samples[Math.ceil(samples.length*.95)-1];
            const row=$('rows').insertRow();
            for(const t of [size,fps.toFixed(1),p95.toFixed(1)+' мс'])row.insertCell().textContent=t;
            if(fps>=Number(target.value)*.98){
              best=size;
              row.style.color='var(--green)';
            }
            if(++level<levels.length)return next();
            return stop(best?'Максимум при ≈'+target.value+' FPS — '+best:'Цель не достигнута даже при 320 × 180.');
          }
        }
        try{render((now-begin)/1000)}catch(e){return stop(e.message)}
        raf=requestAnimationFrame(tick);
      }
      raf=requestAnimationFrame(tick);
    }
    next();
  }
  $('caps').textContent=gl?'WebGL доступен · Размер текстуры до '+gl.getParameter(gl.MAX_TEXTURE_SIZE)+' px':'WebGL недоступен. Можно проверить Canvas 2D.';
  backend.options[1].disabled=!gl;
  backend.onchange=target.onchange=prepare;
  button.onclick=run;
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&raf)stop('Тест прерван при скрытии окна.')});
  prepare();
  return {leave(){if(raf)stop('Тест остановлен.')}};
}
