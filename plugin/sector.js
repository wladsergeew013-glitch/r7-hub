// One world unit per tile. The same renderer drives gameplay and the CPU test.
const Sector = (() => {
  const map = [
    '11111111111111111',
    '1.....1.........1',
    '1.222.1.33.2222.1',
    '1.....2....1....1',
    '1...............1',
    '1.....2....1....1',
    '1.222.1.33.2222.1',
    '1.....1.........1',
    '1.3.2...2..2..3.1',
    '1...111.1.11....1',
    '1.2...........2.1',
    '1...22..3..22...1',
    '1...............1',
    '11111111111111111'
  ];
  const wall = (x,y) => +map[Math.floor(y)][Math.floor(x)];
  const {sin,cos,abs,min,max,hypot,floor} = Math;
  const fov = 0.79;
  function fresh() {
    return {x:2.28,y:4.5,a:0,hp:100,time:0,fire:0,hurt:0,
      bots:[[4.26,5.32],[7,4.2],[15,3],[3,1.5],[1.6,9],[8,10.5],[14,12.4]]
        .map(([x,y],id)=>({x,y,id,hp:3,hit:0,attack:1.6+id*.16}))};
  }

  // Grid traversal yields perpendicular depth when the ray is on the view plane.
  function cast(x,y,dx,dy) {
    let i=floor(x), j=floor(y);
    const sx=dx<0?-1:1, sy=dy<0?-1:1;
    const tx=1/abs(dx), ty=1/abs(dy);
    let u=(sx>0?i+1-x:x-i)*tx, v=(sy>0?j+1-y:y-j)*ty;
    let side, depth, type;
    do {
      side = u>=v;
      if (side) {j+=sy; depth=v; v+=ty}
      else {i+=sx; depth=u; u+=tx}
      type=+map[j][i];
    } while (!type);
    const offset=side?x+dx*depth:y+dy*depth;
    return {depth,type,side,tex:floor(offset*64)&63};
  }
  function move(p,dx,dy) {
    const clear=(x,y)=>!wall(x-.2,y-.2)&&!wall(x+.2,y-.2)&&!wall(x-.2,y+.2)&&!wall(x+.2,y+.2);
    if(clear(p.x+dx,p.y)) p.x+=dx;
    if(clear(p.x,p.y+dy)) p.y+=dy;
  }
  function update(s,keys,dt,sound) {
    const key=k=>Number(keys.has(k));
    s.time+=dt;
    s.fire=max(0,s.fire-dt);
    s.hurt=max(0,s.hurt-dt);
    s.a+=(key('ArrowRight')-key('ArrowLeft'))*2.35*dt;
    const cx=cos(s.a), cy=sin(s.a);
    const forward=max(key('KeyW'),key('ArrowUp'))-max(key('KeyS'),key('ArrowDown'));
    const strafe=key('KeyD')-key('KeyA');
    const speed=dt*2.75/max(1,hypot(forward,strafe));
    move(s,(cx*forward-cy*strafe)*speed,(cy*forward+cx*strafe)*speed);
    if (keys.has('Space') && !s.fire) {
      s.fire=.19;
      sound(165,36,.12);
      let nearest=cast(s.x,s.y,cx,cy).depth, target=null;
      for(const b of s.bots) {
        const dx=b.x-s.x,dy=b.y-s.y,depth=dx*cx+dy*cy;
        if(depth>0 && depth<nearest && abs(dy*cx-dx*cy)<.35) {
          nearest=depth; target=b;
        }
      }
      if(target) {
        target.hit=.13;
        if(--target.hp===0) {
          s.bots.splice(s.bots.indexOf(target),1);
          sound(600,60,.34);
        }
      }
    }
    for (const b of s.bots) {
      b.hit=max(0,b.hit-dt);
      const dx=s.x-b.x,dy=s.y-b.y,d=hypot(dx,dy);
      if (d>7 || d<.001 || cast(b.x,b.y,dx/d,dy/d).depth<d) continue;
      if (d>1.3) move(b,dx/d*dt*.52,dy/d*dt*.52);
      if (d<3.8 && (b.attack-=dt)<=0) {
        s.hurt=.23;
        s.hp=max(0,s.hp-8);
        b.attack=1.9;
        sound(95,55,.2);
      }
    }
  }

  function bitmap(w,h,draw) {
    const c=document.createElement('canvas');
    c.width=w;c.height=h;
    const ctx=c.getContext('2d');
    function box(color,...args){ctx.fillStyle=color;ctx.fillRect(...args)}
    draw(box,ctx);
    return c;
  }
  function material(type) {
    const tile=bitmap(64,64,(r,ctx)=>{
      const dark='#101c27', steel='#466274', cyan='#72fffa';
      r(dark,0,0,64,64);
      if(type===0 || type===4) {
        r(type?'#263643':'#374951',1,1,62,62);
        r('#51616a',2,2,60,1);
        for(let i=0;i<64;i+=16) {
          r('#182530',i+4,6,2,2);r('#182530',i+4,56,2,2);
        }
        if(type) {
          r(dark,4,22,56,20);
          r('#397983',6,25,52,14);
          r('#bcffff',7,28,50,8);
        } else {
          for(let i=14;i<52;i+=4) r('#1a2c39',i,19,2,26);
          r('#a47a39',4,4,13,2);r('#a47a39',47,58,13,2);
        }
      } else {
        r(steel,2,0,60,64);
        r('#263844',3,2,58,59);
        r('#152535',6,10,52,45);
        r('#3a5666',7,11,50,43);
        r('#243847',9,14,46,36);
        for(let x=10;x<56;x+=8) r('#344958',x,15,7,34);
        for(let y=21;y<=45;y+=7) r('#192933',9,y,46,1);
        r('#071826',2,3,60,6);r('#347688',5,4,54,4);r(cyan,7,5,50,2);
        for(const x of [3,56]) {
          r('#0c1622',x,10,5,44);r('#708196',x+1,12,2,40);
          r('#283842',x,20,5,22);
        }
        if(type===2) {
          for(let x=9;x<55;x+=11) {
            r('#152636',x,10,10,45);r('#4b6678',x+1,12,6,40);
            r('#9eb7be',x+1,13,1,38);
          }
          r('#121d26',8,25,48,13);
          for(let i=0;i<42;i++) r(i%12<6?'#ffaa2a':'#20272d',9+i,27,1,9);
        } else {
          r('#1b2a34',13,17,38,28);
          ctx.font='bold 26px monospace';ctx.fillStyle=type===3?'#ffc157':'#a3c4c6';
          ctx.fillText('07',16,41);
        }
        r('#101923',0,55,64,8);
        for(let i=1;i<64;i+=4)r('#39424b',i,56,2,5);
        r(type===3?'#ff8b38':cyan,8,57,13,1);
        r(type===3?'#ff8b38':cyan,43,57,13,1);
      }
    });
    const data=tile.getContext('2d').getImageData(0,0,64,64).data;
    // Pre-bake 32 lighting levels to keep the pixel loop small.
    const texture=new Uint32Array(4096*32);
    for(let i=0;i<4096;i++){
      const noise=((i*37^(i>>3)*277)%17)-8;
      for(let l=0;l<32;l++){
        const f=data[4*i+1]>230?1:l/27;
        const channel=k=>min(255,max(0,6+k*4+(data[4*i+k]+noise)*f))|0;
        texture[l*4096+i]=0xff000000|(channel(2)<<16)|(channel(1)<<8)|channel(0);
      }
    }
    return texture;
  }
  const textures=[0,1,2,3,4].map(material);
  function robot(flash) {
    return bitmap(64,64,(r,ctx)=>{
      const black='#080f16',white='#ffde88',orange=flash?'#fff':'#fa661c';
      const mirror=(c,x,y,w,h)=>{r(c,x,y,w,h);r(c,64-x-w,y,w,h)};
      mirror(black,3,19,14,25);mirror(black,6,15,9,32);
      mirror('#426074',5,21,10,20);mirror('#20313b',6,24,8,16);
      mirror(orange,6,19,8,5);mirror(white,6,19,8,1);
      mirror('#31cedb',7,43,6,3);mirror('#dcffff',9,45,2,5);
      mirror('#37cddb',9,50,2,3);mirror(black,14,26,6,5);
      mirror('#8299a7',15,27,4,2);
      r(black,19,13,26,33);r(black,15,20,34,21);r(black,23,10,18,40);
      r(orange,21,15,22,27);r(orange,17,21,30,17);r(orange,24,12,16,34);
      r(white,25,12,14,2);mirror('#ffad47',21,15,4,6);
      r('#ac3118',20,35,24,6);r('#4b1b1b',23,39,18,5);
      for(let i=24;i<41;i+=4)r(black,i,39,2,4);
      r(black,18,23,28,11);r(black,23,20,18,17);
      r('#5f1016',22,25,20,7);r('#ff2721',26,24,12,9);
      r('#ff8c43',28,25,8,7);r('#ffffce',30,26,4,5);
      mirror('#ff4422',7,29,6,2);
      const glow=ctx.createRadialGradient(32,28,0,32,28,19);
      glow.addColorStop(0,'#ff401478');glow.addColorStop(1,'#ff301400');
      r(glow,12,8,40,40);
    });
  }
  const drones=[robot(false),robot(true)];
  const gun=bitmap(114,83,r=>{
    const pair=(c,x,y,w,h)=>{r(c,x,y,w,h);r(c,114-x-w,y,w,h)};
    const black='#09131d',gray='#5b7788';
    r(black,43,3,28,50);r('#253b48',46,5,22,18);
    r('#92acb2',47,6,20,2);r(black,54,0,6,11);r('#e1fd77',56,1,2,5);
    for(let i=0;i<8;i++) {
      pair(black,39-i*4,15+i*8,18,70);
      pair(gray,41-i*4,17+i*8,10,60);
      pair('#273844',41-i*4,20+i*8,8,5);
    }
    r(black,36,26,42,60);r(gray,39,28,36,51);r('#2f4353',42,31,30,46);
    r(black,44,37,26,33);r('#3bc9bf',48,42,18,8);
    for(let i=0;i<4;i++)r('#dbffdb',49+4*i,43,2,6);
    for(let i=0;i<5;i++)r('#364552',47,54+i*3,20,2);
    pair('#eb7622',24,51,10,31);pair('#ffcb6e',25,52,8,3);
    pair(black,21,63,16,4);pair(black,21,71,16,4);
    r(black,35,72,44,11);r(gray,39,74,36,3);
  });

  function renderer(canvas,w,h) {
    canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.imageSmoothingEnabled=false;
    const frame=ctx.createImageData(w,h),pixels=new Uint32Array(frame.data.buffer);
    const z=new Float32Array(w), focal=w/(2*fov);
    return (s,playing=false)=>{
      const cx=cos(s.a), cy=sin(s.a);
      for(let row=h/2;row<h;row++){
        const dist=focal*.55/(row-h/2+.5);
        const dx=-cy*dist/focal,dy=cx*dist/focal;
        let x=s.x+dist*(cx+cy*fov),y=s.y+dist*(cy-cx*fov);
        const shade=floor(29/(1+dist*.23))*4096;
        let bottom=row*w,top=(h-1-row)*w;
        for(let i=0;i<w;i++,x+=dx,y+=dy) {
          const index=shade+((floor(y*64)&63)<<6)+(floor(x*64)&63);
          pixels[bottom++]=textures[0][index];
          pixels[top++]=textures[(floor(y)%3===1)?4:0][index];
        }
      }
      for(let i=0;i<w;i++){
        const k=(i-w/2)/focal;
        const hit=cast(s.x,s.y,cx-cy*k,cy+cx*k);
        z[i]=hit.depth;
        const len=1.1*focal/hit.depth, start=(h-len)*.5;
        const end=min(h,h-start),step=64/len;
        const col=hit.tex+4096*floor((hit.side?28:31)/(1+hit.depth*.15));
        const texture=textures[hit.type];
        for(let j=max(0,Math.ceil(start));j<end;j++)
          pixels[i+j*w]=texture[col+64*floor((j-start)*step)];
      }
      ctx.putImageData(frame,0,0);
      const visible=s.bots.map(b=>{
        const x=b.x-s.x, y=b.y-s.y;
        return {b,d:x*cx+y*cy,offset:y*cx-x*cy};
      }).filter(t=>t.d>.18).sort((a,b)=>b.d-a.d);
      for(const {b,d,offset} of visible) {
        const size=focal*.88/d;
        const left=floor(w/2+offset*focal/d-size/2);
        const top=floor(h/2+size*(-.52+sin(s.time*3+b.id)*.055));
        const sprite=drones[Number(b.hit>0)];
        let i=max(0,left);
        while(i<min(w,left+size)){
          if(z[i]<d){i++;continue}
          const first=i++;
          while(i<min(w,left+size)&&z[i]>=d)i++;
          ctx.save();ctx.beginPath();ctx.rect(first,0,i-first,h);ctx.clip();
          ctx.drawImage(sprite,left,top,Math.ceil(size),Math.ceil(size));ctx.restore();
        }
      }
      if(playing) {
        if(s.fire>.12) {
          ctx.fillStyle='#ffb431';ctx.fillRect(w*.475,h*.59,w*.05,h*.15);
          ctx.fillStyle='#fff5ca';ctx.fillRect(w*.49,h*.56,w*.02,h*.17);
        }
        ctx.drawImage(gun,w*.37,h*(.665+s.fire*.22),w*.26,h*.34);
        ctx.fillStyle='white';
        for(const n of [-1,1]){
          ctx.fillRect(w/2+n*6-2,h/2-1,4,2);
          ctx.fillRect(w/2-1,h/2+n*6-2,2,4);
        }
        if(s.hurt>0){ctx.fillStyle='rgba(255,32,0,'+s.hurt+')';ctx.fillRect(0,0,w,h)}
      }
    };
  }
  function radar(canvas,s) {
    const ctx=canvas.getContext('2d');
    ctx.save();
    ctx.translate(12,canvas.height-110);
    ctx.scale(7,7);
    ctx.fillStyle='#061119eb';
    ctx.fillRect(0,0,map[0].length,map.length);
    ctx.fillStyle='#4b677a';
    map.forEach((row,y)=>[...row].forEach((cell,x)=>{
      if(cell!=='.')ctx.fillRect(x,y,1,1);
    }));
    ctx.fillStyle='#ff7524';
    for(const bot of s.bots)ctx.fillRect(bot.x-.31,bot.y-.31,.62,.62);
    ctx.translate(s.x,s.y);
    ctx.rotate(s.a);
    ctx.fillStyle='#c1fc51';
    ctx.beginPath();
    ctx.moveTo(1,0);ctx.lineTo(-.5,-.5);ctx.lineTo(-.5,.5);ctx.fill();
    ctx.restore();
  }
  return {fresh,update,renderer,radar};
})();
