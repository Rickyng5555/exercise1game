'use strict';
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const healthEl = document.getElementById('health');
  const statusEl = document.getElementById('status');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayText = document.getElementById('overlayText');
  const startButton = document.getElementById('startButton');
  const pauseButton = document.getElementById('pauseButton');
  const restartButton = document.getElementById('restartButton');
  const muteButton = document.getElementById('muteButton');
  const W = canvas.width, H = canvas.height;
  const keys = new Set();
  const controls = new Set(['ArrowLeft','ArrowRight','Space','KeyA','KeyD','KeyP']);
  const stars = Array.from({length:95}, () => ({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.7+.3,s:12+Math.random()*28}));
  let player, bullets, enemies, particles, score, spawnTimer, shotTimer, elapsed;
  let mode = 'ready', lastTime = 0, animationId = null, muted = false, audioCtx = null;

  function audioReady() {
    if (muted) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (_) { /* Audio is optional if unavailable. */ }
  }
  function tone(frequency, duration, type, volume, endFrequency) {
    if (muted || !audioCtx || audioCtx.state !== 'running') return;
    try {
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency,t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20,endFrequency),t+duration);
      gain.gain.setValueAtTime(volume,t);
      gain.gain.exponentialRampToValueAtTime(.001,t+duration);
      osc.connect(gain);gain.connect(audioCtx.destination);
      osc.start(t);osc.stop(t+duration+.01);
    } catch (_) { /* Gameplay continues if sound fails. */ }
  }
  function reset() {
    player = {x:W/2,y:H-57,w:42,h:40,speed:390,health:3,invulnerable:0};
    bullets=[];enemies=[];particles=[];score=0;spawnTimer=.65;shotTimer=0;elapsed=0;
    keys.clear();scoreEl.textContent='0';updateHealth();
  }
  function updateHealth() {
    healthEl.textContent = Array.from({length:3},(_,i)=>i<player.health?'♥':'♡').join(' ');
    healthEl.setAttribute('aria-label',`${player.health} of 3 health`);
  }
  function setOverlay(title,text,button) {
    overlayTitle.textContent=title;overlayText.innerHTML=text;startButton.textContent=button;
    overlay.classList.remove('hidden');
  }
  function start() {
    audioReady();
    if(animationId!==null){cancelAnimationFrame(animationId);animationId=null;}
    reset();mode='playing';statusEl.textContent='Playing';
    pauseButton.disabled=false;pauseButton.textContent='Pause';overlay.classList.add('hidden');
    lastTime=performance.now();animationId=requestAnimationFrame(frame);
  }
  function pauseToggle() {
    if(mode==='playing') {
      mode='paused';keys.clear();statusEl.textContent='Paused';pauseButton.textContent='Resume';
      setOverlay('Paused','Press P or Resume to continue.','Resume Game');
    } else if(mode==='paused') {
      audioReady();mode='playing';statusEl.textContent='Playing';pauseButton.textContent='Pause';
      overlay.classList.add('hidden');lastTime=performance.now();
    }
  }
  function end() {
    mode='over';keys.clear();statusEl.textContent='Game Over';pauseButton.disabled=true;
    setOverlay('Game Over',`Final score: ${score}<br>Try again and beat your score!`,'Play Again');
  }
  function explode(x,y,color,count=16) {
    for(let i=0;i<count;i++) {
      const a=Math.random()*Math.PI*2,s=50+Math.random()*155;
      particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.3+Math.random()*.4,maxLife:.7,r:2+Math.random()*3,color});
    }
  }
  function spawnEnemy(difficulty) {
    enemies.push({x:24+Math.random()*(W-48),y:-35,w:42,h:34,speed:(65+Math.random()*45)*difficulty});
  }
  function overlaps(a,b) {
    return Math.abs(a.x-b.x)<(a.w+b.w)/2 && Math.abs(a.y-b.y)<(a.h+b.h)/2;
  }
  // Swept vertical collision avoids fast bullets passing through an enemy between frames.
  function bulletHitsEnemy(b,e) {
    return Math.abs(b.x-e.x)<(b.w+e.w)/2 &&
      Math.max(b.y,b.previousY)+b.h/2>e.y-e.h/2 &&
      Math.min(b.y,b.previousY)-b.h/2<e.y+e.h/2;
  }
  function update(dt) {
    elapsed+=dt;
    const difficulty=Math.min(2.25,1+elapsed/75);
    const interval=Math.max(.38,1.3-elapsed*.009);
    const direction=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
    player.x=Math.max(player.w/2,Math.min(W-player.w/2,player.x+direction*player.speed*dt));
    player.invulnerable=Math.max(0,player.invulnerable-dt);
    shotTimer-=dt;
    if(keys.has('Space')&&shotTimer<=0) {
      bullets.push({x:player.x,y:player.y-27,previousY:player.y-27,w:6,h:19,speed:590});
      shotTimer=.22;tone(850,.09,'square',.045,340);
    }
    spawnTimer-=dt;
    if(spawnTimer<=0){spawnEnemy(difficulty);spawnTimer=interval*(.8+Math.random()*.4);}
    for(const b of bullets){b.previousY=b.y;b.y-=b.speed*dt;}
    for(const e of enemies)e.y+=e.speed*dt;
    for(let i=bullets.length-1;i>=0;i--){
      const b=bullets[i];
      if(b.y<-25){bullets.splice(i,1);continue;}
      for(let j=enemies.length-1;j>=0;j--){
        if(bulletHitsEnemy(b,enemies[j])){
          explode(enemies[j].x,enemies[j].y,'#ffad64');
          tone(180,.2,'sawtooth',.075,48);
          bullets.splice(i,1);enemies.splice(j,1);
          score+=10;scoreEl.textContent=String(score);break;
        }
      }
    }
    for(let i=enemies.length-1;i>=0;i--){
      const e=enemies[i];
      if(player.invulnerable<=0&&overlaps(player,e)){
        explode(e.x,e.y,'#ff718c',18);explode(player.x,player.y,'#66e5ff',12);
        tone(135,.32,'sawtooth',.12,35);
        enemies.splice(i,1);player.health--;player.invulnerable=1.5;updateHealth();
        if(player.health<=0){end();break;}
      } else if(e.y-e.h/2>H)enemies.splice(i,1);
    }
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;
      if(p.life<=0)particles.splice(i,1);
    }
    for(const s of stars){s.y+=s.s*dt;if(s.y>H){s.y=0;s.x=Math.random()*W;}}
  }
  function drawShip(x,y,enemy=false){
    ctx.save();ctx.translate(x,y);
    if(enemy){
      ctx.fillStyle='#ff637e';ctx.beginPath();ctx.moveTo(0,18);ctx.lineTo(-21,-12);ctx.lineTo(-10,-7);ctx.lineTo(0,-17);ctx.lineTo(10,-7);ctx.lineTo(21,-12);ctx.closePath();ctx.fill();
      ctx.fillStyle='#ffcf75';ctx.fillRect(-5,-6,10,10);
    }else{
      ctx.fillStyle='#50d8f9';ctx.beginPath();ctx.moveTo(0,-25);ctx.lineTo(23,18);ctx.lineTo(8,13);ctx.lineTo(0,19);ctx.lineTo(-8,13);ctx.lineTo(-23,18);ctx.closePath();ctx.fill();
      ctx.fillStyle='#d9f8ff';ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(7,5);ctx.lineTo(-7,5);ctx.fill();
      ctx.fillStyle='#ffbd61';ctx.fillRect(-5,18,10,8);
    }ctx.restore();
  }
  function draw(){
    ctx.fillStyle='#050b1d';ctx.fillRect(0,0,W,H);
    for(const s of stars){ctx.fillStyle=`rgba(210,233,255,${.35+s.r/2.5})`;ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fill();}
    for(const e of enemies)drawShip(e.x,e.y,true);
    for(const b of bullets){ctx.fillStyle='#fff6a5';ctx.shadowColor='#ffe96c';ctx.shadowBlur=12;ctx.fillRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);ctx.shadowBlur=0;}
    for(const p of particles){ctx.globalAlpha=Math.max(0,Math.min(1,p.life/p.maxLife));ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}
    ctx.globalAlpha=1;
    if(player){
      const flashing=player.invulnerable>0&&Math.floor(player.invulnerable*12)%2===0;
      if(!flashing)drawShip(player.x,player.y);
      if(player.invulnerable>0){ctx.strokeStyle='#75e8ff88';ctx.lineWidth=2;ctx.beginPath();ctx.arc(player.x,player.y,34,0,Math.PI*2);ctx.stroke();}
    }
  }
  function frame(now){
    const dt=Math.min(Math.max(0,(now-lastTime)/1000),.05);lastTime=now;
    if(mode==='playing')update(dt);
    draw();animationId=requestAnimationFrame(frame);
  }
  window.addEventListener('keydown',e=>{
    if(controls.has(e.code))e.preventDefault();
    if(e.code==='KeyP'&&!e.repeat){pauseToggle();return;}
    if(mode==='playing'&&controls.has(e.code))keys.add(e.code);
  });
  window.addEventListener('keyup',e=>{if(controls.has(e.code)){e.preventDefault();keys.delete(e.code);}});
  window.addEventListener('blur',()=>{keys.clear();if(mode==='playing')pauseToggle();});
  startButton.addEventListener('click',()=>{if(mode==='paused')pauseToggle();else start();});
  pauseButton.addEventListener('click',pauseToggle);
  restartButton.addEventListener('click',start);
  muteButton.addEventListener('click',()=>{
    muted=!muted;muteButton.textContent=muted?'Sound: Off':'Sound: On';
    muteButton.setAttribute('aria-pressed',String(muted));if(!muted)audioReady();
  });
  reset();draw();
})();
