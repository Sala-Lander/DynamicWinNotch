(function(){
'use strict';
const SCALE = 3;
const FW = 1920, FH = 1080, FCX = FW/2;
let ACCENT = [122,168,255];          // app.rs DEFAULT_ACCENT
const WHITE = [255,255,255];
const KAPPA = 0.5522847498;
const REG = 400, SEMI = 600;
const TASK_RED=[255,69,58], TASK_ORANGE=[255,159,10], CAM_GREEN=[48,209,88], MIC_ORANGE=[255,159,10];

function rgba(c,a){ return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function clamp(x,a,b){ return Math.min(b,Math.max(a,x)); }
function clamp01(x){ return clamp(x,0,1); }
function lerp(a,b,t){ return a+(b-a)*t; }
function smoothstep(e0,e1,x){ let t=clamp((x-e0)/(e1-e0),0,1); return t*t*(3-2*t); }

// -------------------------------------------------------------- spring.rs, ported 1:1
class Spring{
  constructor(pos, stiffness, ratio){
    this.pos=pos; this.vel=0; this.target=pos;
    this.k=stiffness; this.c=2*ratio*Math.sqrt(stiffness);
  }
  setTarget(t){ this.target=t; }
  atRest(){ return this.pos===this.target && this.vel===0; }
  step(dt){
    if(this.atRest()) return;
    dt = clamp(dt,0,0.1);
    const n = Math.max(1, Math.ceil(dt*240));
    const h = dt/n;
    for(let i=0;i<n;i++){
      const a = -this.k*(this.pos-this.target) - this.c*this.vel;
      this.vel += a*h;
      this.pos += this.vel*h;
    }
    if(Math.abs(this.pos-this.target)<0.005 && Math.abs(this.vel)<0.02){
      this.pos=this.target; this.vel=0;
    }
  }
}
// deterministic small PRNG (mulberry32) so repeated frames of the same render agree
function mulberry32(seed){
  return function(){
    seed |= 0; seed = (seed+0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed>>>15), 1 | seed);
    t = (t + Math.imul(t ^ (t>>>7), 61 | t)) ^ t;
    return ((t ^ (t>>>14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(1337);

// -------- logical geometry (layout::geo, relative to the EXPANDED pill's own frame) ----------
const EXPANDED = {w:452,h:172};
const PEEK = {w:300,h:44};
const COLLAPSED = {w:184,h:32};
const TAB_COUNT = 9;

function buildGeo(){
  const tabW=38, gap=1;
  const strip = TAB_COUNT*tabW + (TAB_COUNT-1)*gap;
  const x0 = (EXPANDED.w - strip)*0.5;
  const ty = 10;
  const tabs = [];
  for(let i=0;i<TAB_COUNT;i++) tabs.push({x:x0+i*(tabW+gap), y:ty, w:tabW, h:24});
  const content = {x:18, y:46, w:EXPANDED.w-36, h:EXPANDED.h-46-14};
  const search = {x:content.x, y:content.y, w:content.w, h:24};
  const art = {x:content.x, y:content.y+10, w:92, h:92};
  const text_x = art.x+art.w+16;
  const text_w = (content.x+content.w) - text_x;
  const cx = text_x + text_w*0.5;
  const cy = content.y + 88;
  const rx = content.x + 128;
  const t_presets = [];
  for(let i=0;i<5;i++) t_presets.push({x:rx+i*58, y:content.y+8, w:52, h:26});
  const by = content.y + 52;
  return {
    pin: {x:EXPANDED.w-18-24, y:ty, w:24, h:24},
    clear: {x:14, y:ty, w:52, h:24},
    tabs, content, search, art,
    text_x, text_w,
    title_y: content.y+20, artist_y: content.y+38,
    bar: {x:text_x, y:content.y+48, w:text_w, h:5},
    time_y: content.y+66,
    prev: {x:cx-70, y:cy-14, w:28, h:28},
    play: {x:cx-17, y:cy-17, w:34, h:34},
    next: {x:cx+42, y:cy-14, w:28, h:28},
    ring_y: content.y+30, ring_r: 21, col_w: content.w/4, net_y: content.y+content.h-9,
    t_ring: {x:content.x+8, y:content.y+8, w:96, h:96},
    t_presets, t_minus:{x:rx,y:by,w:34,h:32}, t_toggle:{x:rx+42,y:by,w:104,h:32},
    t_plus:{x:rx+154,y:by,w:34,h:32}, t_reset:{x:rx+196,y:by,w:62,h:32},
  };
}
const G = buildGeo();
const AGENDA_CARD = {x:G.content.x+G.content.w-142, y:G.content.y, w:142, h:G.content.h};
const NEARBY_W = 150;
const SHELF_RAIL = {x:G.content.x+G.content.w-NEARBY_W, y:G.content.y, w:NEARBY_W, h:G.content.h};
const SHELF_LEFT = {x:G.content.x, y:G.content.y, w:Math.max(G.content.w-NEARBY_W-10,120), h:G.content.h};
const PANEL_W = EXPANDED.w; // launcher.rs PANEL_W == the expanded pill's own width

// EXPANDED frame pinned centred at the top edge of the screen (content only appears once the
// pill is almost fully open, same as the real app, so this fixed frame tracks it closely enough).
const EXP_X = FCX - EXPANDED.w*SCALE/2, EXP_Y = 0;
function D(v){ return v*SCALE; }
function PX(p){ return EXP_X + D(p.x); }
function PY(p){ return EXP_Y + D(p.y); }
const SHELF_DROP_PT = {x:PX(SHELF_LEFT)+D(SHELF_LEFT.w)/2, y:PY(SHELF_LEFT)+D(SHELF_LEFT.h)/2};

function notchPath(x,y,w,h,rBot,ear){
  const rb = clamp(rBot, 0, Math.min(w,h)*0.5);
  ear = clamp(ear, 0, Math.max(h-rb,0));
  const k = KAPPA;
  return `M ${x-ear} ${y}
    Q ${x} ${y} ${x} ${y+ear}
    L ${x} ${y+h-rb}
    C ${x} ${y+h-rb+k*rb} ${x+rb-k*rb} ${y+h} ${x+rb} ${y+h}
    L ${x+w-rb} ${y+h}
    C ${x+w-rb+k*rb} ${y+h} ${x+w} ${y+h-rb+k*rb} ${x+w} ${y+h-rb}
    L ${x+w} ${y+ear}
    Q ${x+w} ${y} ${x+w+ear} ${y}
    Z`;
}
function rrectPath(x,y,w,h,rad){
  const r = Math.min(rad, Math.min(w,h)*0.5);
  const k = KAPPA;
  return `M ${x+r} ${y}
    L ${x+w-r} ${y} C ${x+w-r+k*r} ${y} ${x+w} ${y+r-k*r} ${x+w} ${y+r}
    L ${x+w} ${y+h-r} C ${x+w} ${y+h-r+k*r} ${x+w-r+k*r} ${y+h} ${x+w-r} ${y+h}
    L ${x+r} ${y+h} C ${x+r-k*r} ${y+h} ${x} ${y+h-r+k*r} ${x} ${y+h-r}
    L ${x} ${y+r} C ${x} ${y+r-k*r} ${x+r-k*r} ${y} ${x+r} ${y} Z`;
}

function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'); }
function text(x,y,s,size,weight,color,alpha,anchor){
  return `<text x="${x}" y="${y}" font-size="${D(size*TS)}" font-weight="${weight}" fill="${rgba(color,alpha)}"
    text-anchor="${anchor||'start'}" font-family="'Segoe UI',Inter,system-ui,sans-serif">${esc(s)}</text>`;
}
function rr(x,y,w,h,rad,fill){ return `<path d="${rrectPath(x,y,w,h,D(rad))}" fill="${fill}"/>`; }
function ring(cx,cy,r,strokeW,color,alpha){
  return `<circle cx="${cx}" cy="${cy}" r="${r}" stroke="${rgba(color,alpha)}" stroke-width="${strokeW}" fill="none"/>`;
}
function arc(cx,cy,r,frac,color,alpha,strokeW){
  frac = clamp(frac,0,0.9999);
  if(frac<0.004) return '';
  const a0 = -Math.PI/2, a1 = a0 + Math.PI*2*frac;
  const x0=cx+r*Math.cos(a0), y0=cy+r*Math.sin(a0);
  const x1=cx+r*Math.cos(a1), y1=cy+r*Math.sin(a1);
  const large = frac>0.5?1:0;
  return `<path d="M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}" stroke="${rgba(color,alpha)}"
    stroke-width="${strokeW}" fill="none" stroke-linecap="round"/>`;
}
const _measureCanvas = document.createElement('canvas');
const _measureCtx = _measureCanvas.getContext('2d');
function measureText(str, size, weight){
  _measureCtx.font = `${weight>=600?600:400} ${D(size*TS)}px 'Segoe UI',Inter,system-ui,sans-serif`;
  return _measureCtx.measureText(str).width;
}

// ---------------------------------------------------------------- tab glyphs (ui.rs draw_tab_icon)
// cx,cy are already device-space (screen px); every offset below is run through D() before use,
// which is the bug the first cut had (unscaled offsets produced garbled icons).
function tabIcon(i,cx,cy,alpha){
  const ink = rgba(WHITE,alpha);
  const sw = D(1.4);
  const seg = (x0,y0,x1,y1)=>`<line x1="${cx+D(x0)}" y1="${cy+D(y0)}" x2="${cx+D(x1)}" y2="${cy+D(y1)}" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round"/>`;
  const poly = (pts,closed)=>{
    const d = pts.map((p,idx)=> (idx===0?'M':'L')+` ${cx+D(p[0])} ${cy+D(p[1])}`).join(' ');
    return `<path d="${d}${closed?' Z':''}" stroke="${ink}" stroke-width="${sw}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
  };
  const rrS = (x,y,w,h,rad)=>`<path d="${rrectPath(cx+D(x),cy+D(y),D(w),D(h),D(rad))}" stroke="${ink}" stroke-width="${sw}" fill="none"/>`;
  const circS = (dx,dy,r)=>`<circle cx="${cx+D(dx)}" cy="${cy+D(dy)}" r="${D(r)}" stroke="${ink}" stroke-width="${sw}" fill="none"/>`;
  const dot = (dx,dy,r)=>`<circle cx="${cx+D(dx)}" cy="${cy+D(dy)}" r="${D(r)}" fill="${ink}"/>`;
  switch(i){
    case 0: // Home: roof + walls
      return poly([[-6.5,-0.5],[0,-6.5],[6.5,-0.5]], true) + poly([[-4.5,-1.5],[-4.5,6.0],[4.5,6.0],[4.5,-1.5]]);
    case 1: return poly([[-3.5,-5],[4.5,0],[-3.5,5]], true); // Media: play triangle
    case 2: // Clipboard: board + clip + two lines
      return rrS(-4.5,-4,9,10,2) + rrS(-2.2,-6,4.4,3,1) + seg(-2.5,0.5,2.5,0.5) + seg(-2.5,3,2.5,3);
    case 3: { // System: three sliders, each with its own knob x
      let s='';
      [[-4.5,-3],[0,3],[4.5,-1.5]].forEach(([y,kx])=>{
        s += seg(-6,y,6,y);
        s += dot(kx,y,1.9);
      });
      return s;
    }
    case 4: return circS(0,0,6) + seg(0,-3.5,0,0) + seg(0,0,2.5,1); // Timer: clock
    case 5: return circS(0,0,6.5) + poly([[-3,0],[-0.8,2.2],[3.2,-2.4]]); // Tasks: check
    case 6: // Agenda: calendar
      return rrS(-6,-5,12,11,2) + seg(-6,-1.5,6,-1.5) + seg(-2.5,-7,-2.5,-3.5) + seg(2.5,-7,2.5,-3.5);
    case 7: // Shelf: tray
      return poly([[-6.5,-4],[-2,-4],[-0.5,-2.2],[6.5,-2.2],[6.5,4.5],[-6.5,4.5]], true);
    case 8: { // Settings: gear
      let s = circS(0,0,4) + dot(0,0,1.2);
      for(let k=0;k<8;k++){
        const t = k*Math.PI/4;
        s += seg(5.2*Math.cos(t),5.2*Math.sin(t), 6.8*Math.cos(t),6.8*Math.sin(t));
      }
      return s;
    }
  }
  return '';
}

function fmtClock(sec){
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec/3600), m = Math.floor((sec%3600)/60), s = sec%60;
  const pad=(n)=>String(n).padStart(2,'0');
  return h>0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
function fmtTime(ms){ return fmtClock(ms/1000); }
function fmtBytes(mb){ return mb>=1 ? `${mb.toFixed(1)} MB` : `${Math.round(mb*1000)} KB`; }

function kindIcon(kind, cx, cy, a){
  switch(kind){
    case 'color':
      return `<path d="${rrectPath(cx-D(10.8),cy-D(10.8),D(21.6),D(21.6),D(6.5))}" fill="${rgba(WHITE,0.20*a)}"/>
        <path d="${rrectPath(cx-D(10),cy-D(10),D(20),D(20),D(6))}" fill="${rgba([255,138,101],a)}"/>`;
    case 'link': {
      const col = rgba([120,190,255],0.95*a);
      return `<circle cx="${cx}" cy="${cy}" r="${D(7)}" stroke="${col}" stroke-width="${D(1.4)}" fill="none"/>
        <line x1="${cx-D(7)}" y1="${cy}" x2="${cx+D(7)}" y2="${cy}" stroke="${col}" stroke-width="${D(0.6)}"/>
        <line x1="${cx}" y1="${cy-D(7)}" x2="${cx}" y2="${cy+D(7)}" stroke="${col}" stroke-width="${D(0.6)}"/>
        <circle cx="${cx}" cy="${cy}" r="${D(3.2)}" stroke="${col}" stroke-width="${D(1)}" fill="none"/>`;
    }
    case 'text':
    default: {
      let s='';
      [12,9,11].forEach((w,k)=>{
        s += `<path d="${rrectPath(cx-D(6),cy-D(5.5)+D(k*4.4),D(w),D(1.6),D(0.8))}" fill="${rgba(WHITE,0.45*a)}"/>`;
      });
      return s;
    }
  }
}
function pageSystem(a, fracs){
  let s='';
  const cols = [
    {label:'CPU', color:[90,200,250], frac:fracs[0], sub:'8 threads', pctText:true},
    {label:'GPU', color:[255,159,10], frac:fracs[1], sub:'', pctText:true},
    {label:'Memory', color:[191,90,242], frac:fracs[2], sub:((9.6+fracs[2]*0.6).toFixed(1))+"/16 GB", pctText:true},
    {label:'Battery', color:[48,209,88], frac:0.84, sub:'Plugged in', pctText:true},
  ];
  const cy = PY({x:0,y:G.ring_y});
  cols.forEach((c,i)=>{
    const cx = PX({x:G.content.x + G.col_w*(i+0.5), y:0});
    s += ring(cx,cy,D(21),D(5),WHITE,0.10*a);
    s += arc(cx,cy,D(21), c.frac, c.color, a, D(5));
    const val = `${Math.round(c.frac*100)}%`;
    s += text(cx, cy+D(4.5), val, 12.5, SEMI, WHITE, a, 'middle');
    s += text(cx, cy+D(21)+D(18), c.label, 10.5, SEMI, WHITE, 0.9*a, 'middle');
    if(c.sub) s += text(cx, cy+D(21)+D(31), c.sub, 9, REG, WHITE, 0.42*a, 'middle');
  });
  const netCx = PX({x:G.content.x+G.content.w*0.5,y:0});
  const netY = PY({x:0,y:G.net_y});
  const down = Math.round(600+fracs[0]*700), up = Math.round(40+fracs[1]*90);
  s += text(netCx, netY, `↓ ${down} KB/s   ↑ ${up} KB/s`, 11, REG, WHITE, 0.55*a, 'middle');
  return s;
}
function catIcon(name,cx,cy,a){
  switch(name){
    case 'Look':
      return `<circle cx="${cx}" cy="${cy}" r="${D(7)}" fill="${rgba(ACCENT,a)}"/>
        <circle cx="${cx-D(1.5)}" cy="${cy-D(1.5)}" r="${D(2.4)}" fill="${rgba(WHITE,0.9*a)}"/>`;
    case 'General': {
      let s='';
      [[-5,-4],[0,0],[-1,4]].forEach(([y,kx])=>{
        s += `<line x1="${cx-D(7)}" y1="${cy+D(y)}" x2="${cx+D(7)}" y2="${cy+D(y)}" stroke="${rgba(WHITE,0.6*a)}" stroke-width="${D(1.4)}"/>`;
        s += `<circle cx="${cx+D(kx)}" cy="${cy+D(y)}" r="${D(2.2)}" fill="${rgba(ACCENT,a)}"/>`;
      });
      return s;
    }
    case 'Peeks': {
      let s='';
      [[-4.5,-4.5],[0.5,-4.5],[-4.5,0.5],[0.5,0.5]].forEach(([dx,dy])=>{
        s += `<rect x="${cx+D(dx)}" y="${cy+D(dy)}" width="${D(4)}" height="${D(4)}" rx="${D(1.2)}" fill="${rgba(ACCENT,a)}"/>`;
      });
      return s;
    }
    case 'Sounds': return speakerIcon(cx,cy,a);
    case 'Focus':
      return `<circle cx="${cx}" cy="${cy}" r="${D(7)}" fill="none" stroke="${rgba(WHITE,0.7*a)}" stroke-width="${D(1.5)}"/>
        <path d="M ${cx} ${cy-D(5)} A ${D(6)} ${D(6)} 0 1 0 ${cx+D(0.1)} ${cy-D(5)}" fill="${rgba(WHITE,0.7*a)}"/>`;
    case 'Data':
      return `<path d="${rrectPath(cx-D(7),cy-D(5),D(14),D(10),D(2))}" fill="none" stroke="${rgba(WHITE,0.7*a)}" stroke-width="${D(1.4)}"/>
        <line x1="${cx-D(7)}" y1="${cy-D(1)}" x2="${cx+D(7)}" y2="${cy-D(1)}" stroke="${rgba(WHITE,0.7*a)}" stroke-width="${D(1.2)}"/>`;
    default: return '';
  }
}
function folderGlyphTile(cx,cy,s_,a){
  const w=D(30*s_), h=D(22*s_);
  const x=cx-w/2, y=cy-h/2+D(4*s_); // keep h roughly centred, tab sits slightly above
  let out = `<rect x="${x+D(6*s_)}" y="${y-D(8*s_)}" width="${D(12*s_)}" height="${D(6*s_)}" rx="${D(2*s_)}" fill="${rgba([217,154,61],0.95*a)}"/>`;
  out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${D(3*s_)}" fill="${rgba([232,173,77],0.95*a)}"/>`;
  out += `<rect x="${x}" y="${y+h*0.4}" width="${w}" height="${h*0.6}" rx="${D(3*s_)}" fill="${rgba([247,199,104],0.95*a)}"/>`;
  return out;
}
function pageShelf(a, sim){
  let s='';
  const left = {x:PX(SHELF_LEFT), y:PY(SHELF_LEFT), w:D(SHELF_LEFT.w), h:D(SHELF_LEFT.h)-D(6)};
  const tileW=74, tileH=84, gap=8;

  if(sim.ask.active){
    // INCOMING card covers the tile strip, exactly like ui.rs draw_ask / layout::ask_geo.
    const card = {x:left.x, y:left.y, w:left.w, h:left.h};
    s += `<path d="${rrectPath(card.x,card.y,card.w,card.h,D(16))}" fill="${rgba(ACCENT,0.10*a)}"/>`;
    s += dashedFrame(card, ACCENT, 0.55*a);
    s += text(card.x+D(14), card.y+D(16), "INCOMING", 8, SEMI, ACCENT, 0.85*a);
    s += text(card.x+D(14), card.y+D(36), sim.ask.from, 13, SEMI, WHITE, 0.95*a);
    s += text(card.x+D(14), card.y+D(52), `${sim.ask.files} files · ${fmtBytes(sim.ask.mb)}`, 10, REG, WHITE, 0.55*a);
    const bw=D(86), bh=D(22), by=card.y+card.h-bh-D(6);
    const acceptHot = sim.ask.acceptHot;
    s += `<path d="${rrectPath(card.x+D(8),by,bw,bh,D(11))}" fill="${rgba(ACCENT,(acceptHot?0.42:0.22)*a)}"/>`;
    s += text(card.x+D(8)+bw/2, by+bh/2+D(4), "Accept", 11, SEMI, ACCENT, 0.95*a, 'middle');
    s += `<path d="${rrectPath(card.x+card.w-bw-D(8),by,bw,bh,D(11))}" fill="${rgba(WHITE,0.08*a)}"/>`;
    s += text(card.x+card.w-bw-D(8)+bw/2, by+bh/2+D(4), "Decline", 11, SEMI, WHITE, 0.8*a, 'middle');
  } else {
    const over = sim.dragOver;
    const area = {x:left.x, y:left.y, w:left.w, h:left.h};
    if(sim.tiles.length===0){
      if(over) s += `<path d="${rrectPath(area.x,area.y,area.w,area.h,D(16))}" fill="${rgba(ACCENT,0.14*a)}"/>`;
      s += dashedFrame(area, over?ACCENT:WHITE, (over?1.0:0.26)*a);
      const cx = area.x+area.w/2;
      s += trayIcon(cx, area.y+D(32), over?1.5:1.5, over?WHITE:ACCENT, (over?1.0:0.8)*a);
      s += text(cx, area.y+D(66), over?"Release to add":"Drop files here", 14, SEMI, WHITE, 0.9*a, 'middle');
      s += text(cx, area.y+D(84), over?"":"A temporary place · drag them out again later", 11, REG, WHITE, 0.45*a, 'middle');
    } else {
      sim.tiles.forEach((t,i)=>{
        const tx = left.x + i*(D(tileW)+D(gap));
        const ty = left.y;
        const sc = clamp(t.pop.pos,0,1.3);
        const w = D(tileW)*sc, h = D(tileH)*sc;
        const ox2 = tx + (D(tileW)-w)/2, oy2 = ty + (D(tileH)-h)/2;
        s += `<path d="${rrectPath(ox2,oy2,w,h,D(14)*sc)}" fill="${rgba(WHITE,0.07*a)}"/>`;
        const icon = {x:tx+D(tileW)/2-D(17)*sc, y:ty+D(9)*sc, w:D(34)*sc, h:D(34)*sc};
        if(t.icon==='folder'){
          s += folderGlyphTile(icon.x+icon.w/2, icon.y+icon.h/2+D(3)*sc, sc, a);
        } else {
          s += `<path d="${rrectPath(icon.x,icon.y,icon.w,icon.h,D(9)*sc)}" fill="${rgba(t.color,0.95*a)}"/>`;
          s += text(icon.x+icon.w/2, icon.y+D(21)*sc, "FILE", 9.5*sc, SEMI, [0,0,0], 0.8*a, 'middle');
        }
        s += text(tx+D(tileW)/2, ty+D(58), t.label, 10.5, REG, WHITE, 0.92*a*clamp(sc,0,1), 'middle');
        s += text(tx+D(tileW)/2, ty+D(72), t.size, 9.5, REG, WHITE, 0.45*a*clamp(sc,0,1), 'middle');
      });
      if(over){
        s += `<path d="${rrectPath(area.x,area.y,area.w,area.h,D(16))}" fill="${rgba(ACCENT,0.16*a)}"/>`;
        s += dashedFrame(area, ACCENT, a);
        s += text(area.x+area.w/2, area.y+area.h/2+D(4), "Release to add", 14, SEMI, WHITE, a, 'middle');
      } else {
        s += text(left.x+D(2), left.y+D(104), "A temporary place · drag out to use", 10, REG, WHITE, 0.45*a);
      }
    }
  }

  // Nearby rail (unchanged by the ask overlay: it always shows the discovered devices).
  const rail = {x:PX(SHELF_RAIL), y:PY(SHELF_RAIL), w:D(SHELF_RAIL.w), h:D(SHELF_RAIL.h)};
  s += `<rect x="${rail.x-D(5)}" y="${PY({x:0,y:G.content.y})}" width="${D(1)}" height="${D(G.content.h)-D(4)}" fill="${rgba(WHITE,0.07*a)}"/>`;
  s += text(rail.x+D(2), PY({x:0,y:G.content.y+9}), "NEARBY", 8, SEMI, WHITE, 0.35*a);
  s += text(rail.x+rail.w-D(2), PY({x:0,y:G.content.y+9}), "2", 8.5, SEMI, WHITE, 0.3*a, 'end');
  const devices = [
    {name:"Sala-Lander Phone", meta:"Encrypted · Android"},
    {name:"Studio-PC", meta:"Encrypted · Windows"},
  ];
  devices.forEach((d,i)=>{
    const r = {x:rail.x, y:rail.y+D(16)+i*D(34), w:rail.w, h:D(30)};
    const hl = sim.ask.active && i===0;
    s += `<path d="${rrectPath(r.x,r.y,r.w,r.h,D(9))}" fill="${hl?rgba(ACCENT,0.20*a):rgba(WHITE,0.05*a)}"/>`;
    const ix = r.x+D(18), iy = r.y+r.h/2;
    s += `<circle cx="${ix}" cy="${iy}" r="${D(8)}" fill="${rgba(ACCENT,0.22*a)}"/>`;
    s += text(ix, iy+D(3), d.name[0].toUpperCase(), 8.5, SEMI, ACCENT, 0.95*a, 'middle');
    s += text(r.x+D(28), r.y+D(12.5), d.name, 9.5, SEMI, WHITE, 0.9*a);
    s += text(r.x+D(28), r.y+D(23), d.meta, 8, REG, WHITE, 0.35*a);
  });
  return s;
}
function dashedFrame(r, color, alpha){
  const col = rgba(color,alpha);
  const t = D(1.6), dash = D(7), gap = D(5);
  return `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${D(14)}" fill="none"
    stroke="${col}" stroke-width="${t}" stroke-dasharray="${dash} ${gap}"/>`;
}
function trayIcon(cx,cy,scale,color,a){
  const k = scale;
  const pts = [[-6.5,-4],[-2,-4],[-0.5,-2.2],[6.5,-2.2],[6.5,4.5],[-6.5,4.5]];
  const d = pts.map((p,idx)=> (idx===0?'M':'L')+` ${cx+D(p[0]*k)} ${cy+D(p[1]*k)}`).join(' ');
  return `<path d="${d} Z" stroke="${rgba(color,a)}" stroke-width="${D(1.6*k)}" fill="none" stroke-linejoin="round"/>`;
}

// -------- peek content (ui.rs draw_peek): icon + two lines (+ eq for Track) -------------------
// Speaker cone with sound-wave arcs (ui.rs draw_speaker), reused for the Volume peek and the
// Settings > Sounds category icon.
function speakerIcon(cx,cy,a){
  const x = cx-D(6);
  const cone = [[x,cy-D(2.5)],[x+D(3),cy-D(2.5)],[x+D(7),cy-D(6)],[x+D(7),cy+D(6)],[x+D(3),cy+D(2.5)],[x,cy+D(2.5)]];
  const d = cone.map((p,i)=>(i===0?'M':'L')+` ${p[0]} ${p[1]}`).join(' ')+' Z';
  let s = `<path d="${d}" fill="${rgba(WHITE,0.9*a)}"/>`;
  const bx = x+D(6);
  [4.5,8.0].forEach(r=>{
    const a0=-0.8, a1=1.6;
    const x0=bx+D(r)*Math.cos(a0), y0=cy+D(r)*Math.sin(a0);
    const x1=bx+D(r)*Math.cos(a1), y1=cy+D(r)*Math.sin(a1);
    s += `<path d="M ${x0} ${y0} A ${D(r)} ${D(r)} 0 0 1 ${x1} ${y1}" stroke="${rgba(WHITE,0.9*a)}" stroke-width="${D(1.5)}" fill="none"/>`;
  });
  return s;
}
// Battery body + fill + bolt (ui.rs draw_power_icon / battery_color), for the Power peek.
function batteryColor(pct,charging){
  if(charging || pct>30) return [48,209,88];
  if(pct>15) return [255,159,10];
  return [255,69,58];
}
function powerIcon(cx,cy,level,charging,a){
  const pct = Math.round(clamp01(level)*100);
  const col = batteryColor(pct,charging);
  const bx=cx-D(13), by=cy-D(7), bw=D(24), bh=D(14);
  let s = `<path d="${rrectPath(bx,by,bw,bh,D(4))}" fill="none" stroke="${rgba(WHITE,0.75*a)}" stroke-width="${D(1.5)}"/>`;
  s += `<rect x="${bx+bw+D(1.5)}" y="${cy-D(2.5)}" width="${D(2.2)}" height="${D(5)}" rx="${D(1)}" fill="${rgba(WHITE,0.6*a)}"/>`;
  const fillW = Math.max(D(2), (bw-D(5))*clamp01(level));
  s += `<path d="${rrectPath(bx+D(2.5),by+D(2.5),fillW,bh-D(5),D(2))}" fill="${rgba(col,a)}"/>`;
  if(charging){
    s += `<path d="M ${cx-D(0.6)} ${cy-D(5.5)} L ${cx-D(4)} ${cy+D(1)} L ${cx-D(0.8)} ${cy+D(1)}
      L ${cx-D(2.5)} ${cy+D(5.5)} L ${cx+D(4)} ${cy-D(1.5)} L ${cx-D(0.2)} ${cy-D(1.5)} Z" fill="rgba(0,0,0,${0.85*a})"/>`;
  }
  return s;
}
function drawPeek(silRect, a, pk){
  const p = silRect;
  const cy = p.y+p.h/2;
  const cell = {x:p.x+D(10), y:cy-D(15), w:D(30), h:D(30)};
  let s='';
  const bg = ()=> `<path d="${rrectPath(cell.x,cell.y,cell.w,cell.h,D(8))}" fill="${rgba(WHITE,0.10*a)}"/>`;
  const ccx = cell.x+cell.w/2, ccy = cell.y+cell.h/2;
  if(pk.kind==='power'){
    s += bg();
    s += powerIcon(ccx, ccy, pk.level, false, a);
  } else if(pk.kind==='volume'){
    s += bg();
    s += speakerIcon(ccx-D(2), ccy, a);
  } else if(pk.kind==='task'){
    s += bg();
    const col = pk.due ? TASK_RED : ACCENT;
    s += `<circle cx="${ccx}" cy="${ccy}" r="${D(7)}" stroke="${rgba(col,a)}" stroke-width="${D(1.6)}" fill="none"/>
      <path d="M ${ccx-D(3)} ${ccy} L ${ccx-D(0.8)} ${ccy+D(2.2)} L ${ccx+D(3.2)} ${ccy-D(2.4)}"
      stroke="${rgba(col,a)}" stroke-width="${D(1.6)}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
  } else if(pk.kind==='download'){
    s += bg();
    s += `<path d="M ${ccx} ${ccy-D(7.5)} L ${ccx} ${ccy+D(3)} M ${ccx-D(4.5)} ${ccy-D(1.5)} L ${ccx} ${ccy+D(3)} L ${ccx+D(4.5)} ${ccy-D(1.5)}
      M ${ccx-D(7)} ${ccy+D(7.5)} L ${ccx+D(7)} ${ccy+D(7.5)}" stroke="${rgba(ACCENT,a)}" stroke-width="${D(1.8)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else if(pk.kind==='notification'){
    s += bg();
    s += `<path d="M ${ccx-D(6)} ${ccy+D(3)} A ${D(6.5)} ${D(6.5)} 0 0 1 ${ccx+D(6)} ${ccy+D(3)}"
      stroke="${rgba(WHITE,0.92*a)}" stroke-width="${D(1.6)}" fill="none"/>
      <path d="M ${ccx-D(6.5)} ${ccy+D(3)} L ${ccx+D(6.5)} ${ccy+D(3)}" stroke="${rgba(WHITE,0.92*a)}" stroke-width="${D(1.6)}" stroke-linecap="round"/>
      <circle cx="${ccx}" cy="${ccy+D(7)}" r="${D(1.6)}" fill="${rgba(WHITE,0.92*a)}"/>
      <circle cx="${ccx+D(6.5)}" cy="${ccy-D(6)}" r="${D(2.6)}" fill="${rgba(TASK_RED,a)}"/>`;
  }
  if(pk.tabIcon!=null && pk.tabIcon>=0){ s += bg(); s += tabIcon(pk.tabIcon, ccx, ccy, 0.95*a); }
  else if(pk.glyph){ s += bg(); s += text(ccx, ccy+D(5), pk.glyph, 14, SEMI, WHITE, 0.95*a, 'middle'); }
  const x = cell.x + D(40);
  const rightPad = pk.kind==='track' ? D(38) : (pk.kind==='volume' ? D(14+72+10) : D(14));
  const w = Math.max(D(20), (p.x+p.w-rightPad) - x);
  s += text(x, cy-D(2), pk.line1, 13, SEMI, WHITE, a);
  s += text(x, cy+D(12), pk.line2, 11, REG, WHITE, 0.55*a);
  if(pk.kind==='volume'){
    const barW=D(72), barH=D(4), bx=p.x+p.w-D(14)-barW, by=cy-barH/2;
    s += `<rect x="${bx}" y="${by}" width="${barW}" height="${barH}" rx="${D(2)}" fill="${rgba(WHITE,0.18*a)}"/>`;
    s += `<rect x="${bx}" y="${by}" width="${barW*clamp01(pk.level)}" height="${barH}" rx="${D(2)}" fill="${rgba(ACCENT,a)}"/>`;
  }
  return s;
}

// -------- collapsed pill content (ui.rs draw_compact): art thumb + equalizer -----------------
function pageCompact(silRect, a, nowT){
  const cy = silRect.y+silRect.h/2;
  const right = silRect.x+silRect.w-D(14);
  let s='';
  s += `<path d="${rrectPath(silRect.x+D(11), cy-D(10), D(20), D(20), D(6))}" fill="url(#art1)" opacity="${a}"/>`;
  s += drawEqAbs(right-D(14), cy, true, nowT, ACCENT, a);
  return s;
}
function drawEqAbs(right,cy,playing,t,color,a){
  const N=4, REST=[0.25,0.50,0.35,0.20], bw=D(2.6), gap=D(2.2), maxH=D(14);
  const x0 = right-(N*bw+(N-1)*gap);
  let s='';
  for(let i=0;i<N;i++){
    const f = playing ? 0.5+0.5*Math.sin(t*(5+1.7*i)+i*1.9) : REST[i];
    const h = (0.22+0.78*f)*maxH;
    s += `<path d="${rrectPath(x0+i*(bw+gap), cy+maxH*0.5-h, bw, h, D(1.3))}" fill="${rgba(color,a)}"/>`;
  }
  return s;
}

// =====================================================================================
// Live, interactive Notch Island. Drawing code is the app-replica from the promo renderer
// (ui.rs / layout.rs / spring.rs ported 1:1); everything below drives it with real input.
// =====================================================================================
const VBX = 0, VBW = 1920, VBH = 1080;
let TS = 1;                                   // text scale (Settings > Look)
const MAXLINES = 9, HEADER_H = 44, LINE_H = 26, PAD_B = 10;

// -------- Home tab geometry (layout::home_geo / home_media_art / home_media_transport) ----------
const HOME_GAP = 8;
function buildHomeGeo(content){
  const media = {x:content.x, y:content.y, w:Math.round(content.w*0.38), h:content.h};
  const midX = media.x+media.w+HOME_GAP;
  const colW = Math.round((content.x+content.w-midX-HOME_GAP)/2);
  const rightX = midX+colW+HOME_GAP;
  const topH = Math.round((content.h-HOME_GAP)/2);
  const bottomY = content.y+topH+HOME_GAP;
  const bottomH = (content.y+content.h)-bottomY;
  return {
    media,
    weather: {x:midX, y:content.y, w:colW, h:topH},
    agenda: {x:rightX, y:content.y, w:(content.x+content.w)-rightX, h:topH},
    timer: {x:midX, y:bottomY, w:colW, h:bottomH},
    shelf: {x:rightX, y:bottomY, w:(content.x+content.w)-rightX, h:bottomH},
  };
}
function homeMediaArt(media){
  const s = Math.max(Math.min(Math.round(media.h*0.5), Math.round(media.w*0.42)), 20);
  return {x:media.x+12, y:media.y+8, w:s, h:s};
}
function homeMediaTransport(media){
  const art = homeMediaArt(media);
  const top = art.y+art.h, avail = (media.y+media.h)-top;
  const wide = avail>=35, gap = wide?12:5, btn = wide?20:16;
  const group = 3+gap+btn;
  const y = Math.round(top+Math.max((avail-group)/2,0));
  const bar = {x:media.x+12, y, w:media.w-24, h:3};
  const cy = y+3+gap+btn/2, mcx = media.x+media.w/2;
  const play = {x:mcx-btn/2, y:cy-btn/2, w:btn, h:btn};
  const side = btn*0.9;
  const prev = {x:play.x-12-side, y:cy-side/2, w:side, h:side};
  const next = {x:play.x+btn+12, y:cy-side/2, w:side, h:side};
  return {bar,prev,play,next};
}
const HOME = buildHomeGeo(G.content);

// ---- logical-space drawing helpers (x,y,w,h in app px, relative to the expanded frame) ----
const lx = v => EXP_X + D(v), ly = v => D(v);
const LR = r => ({x:lx(r.x), y:ly(r.y), w:D(r.w), h:D(r.h)});
function T(str,x,y,size,weight,color,alpha,anchor){ return text(lx(x), ly(y), str, size, weight, color, alpha, anchor); }
function RR(r,rad,fill){ return `<path d="${rrectPath(lx(r.x),ly(r.y),D(r.w),D(r.h),D(rad))}" fill="${fill}"/>`; }
function RS(r,rad,stroke,w){ return `<path d="${rrectPath(lx(r.x),ly(r.y),D(r.w),D(r.h),D(rad))}" fill="none" stroke="${stroke}" stroke-width="${D(w)}"/>`; }
function CI(x,y,r,fill){ return `<circle cx="${lx(x)}" cy="${ly(y)}" r="${D(r)}" fill="${fill}"/>`; }
function infl(r,d){ return {x:r.x-d,y:r.y-d,w:r.w+2*d,h:r.h+2*d}; }
function inR(r,x,y){ return x>=r.x && x<r.x+r.w && y>=r.y && y<r.y+r.h; }
let _cid = 0;
function clipped(r, inner){ const id='nc'+(++_cid); const q=LR(r);
  return `<clipPath id="${id}"><rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`; }
function tfit(str,size,weight,maxW){ // maxW in logical px
  if(measureText(str,size,weight) <= D(maxW)) return str;
  let lo=0, hi=str.length;
  while(lo<hi){ const m=(lo+hi+1)>>1; if(measureText(str.slice(0,m)+'…',size,weight)<=D(maxW)) lo=m; else hi=m-1; }
  return str.slice(0,lo)+'…';
}
function magnifier(cx,cy,a){
  const col = rgba(WHITE,0.7*a);
  return `<circle cx="${lx(cx)}" cy="${ly(cy)-D(1)}" r="${D(5)}" stroke="${col}" stroke-width="${D(1.4)}" fill="none"/>
   <line x1="${lx(cx)+D(3.3)}" y1="${ly(cy)+D(2.3)}" x2="${lx(cx)+D(7)}" y2="${ly(cy)+D(6)}" stroke="${col}" stroke-width="${D(1.4)}" stroke-linecap="round"/>`;
}
function caretOn(){ return (S.now*2)%1 < 0.5; }

// ---- config (settings.rs ROWS) -------------------------------------------------------------
const ACCENTS = [[122,168,255],[48,209,88],[255,159,10],[255,95,160],[191,90,242],[255,69,58]];
const ROWDEFS = {
  expandOn:{label:'Expand on',ctl:'seg',opts:['Hover','Click'],def:0},
  style:{label:'Style',ctl:'seg',opts:['Notch','Island'],def:0},
  accent:{label:'Accent colour',ctl:'swatch',def:0},
  albumArt:{label:'Album art',ctl:'toggle',def:true},
  equalizer:{label:'Equalizer bars',ctl:'toggle',def:true},
  autoPeek:{label:'Peek on track / copy',ctl:'toggle',def:true,grid:'Track / copy'},
  powerAlerts:{label:'Battery & charger alerts',ctl:'toggle',def:true,grid:'Battery'},
  clipImages:{label:'Clipboard images',ctl:'toggle',def:true},
  notifications:{label:'Notification peeks',ctl:'toggle',def:true,grid:'Notifications'},
  volumePeek:{label:'Volume peek',ctl:'toggle',def:true,grid:'Volume'},
  brightnessPeek:{label:'Brightness peek',ctl:'toggle',def:true,grid:'Brightness'},
  lockPeek:{label:'Caps / Num Lock peek',ctl:'toggle',def:true,grid:'Caps / Num Lock'},
  btPeek:{label:'Bluetooth peek',ctl:'toggle',def:true,grid:'Bluetooth'},
  privacyDot:{label:'Mic & camera indicator',ctl:'toggle',def:true,grid:'Mic & camera'},
  downloadPeek:{label:'Download progress peek',ctl:'toggle',def:true,grid:'Downloads'},
  wifiPeek:{label:'Wi-Fi peek',ctl:'toggle',def:true,grid:'Wi-Fi'},
  shelfPeek:{label:'Open shelf on file drag',ctl:'toggle',def:true,grid:'Drag to shelf'},
  dnd:{label:'Do not disturb',ctl:'seg',opts:['Off','On','Games'],def:0},
  privacy:{label:'Skip password managers',ctl:'toggle',def:true},
  historySize:{label:'Clipboard history',ctl:'step',def:50,min:10,max:200,step:10,fmt:v=>String(v)},
  hideFullscreen:{label:'Hide in full screen',ctl:'toggle',def:true},
  fullscreenMode:{label:'Full screen behaviour',ctl:'seg',opts:['Hide','Game bar'],def:0},
  gameFrames:{label:'Game bar: frames',ctl:'chips',opts:['FPS','1%','0.1%','ms'],def:[true,false,false,false]},
  gameSystem:{label:'Game bar: system',ctl:'chips',opts:['CPU','GPU','RAM','Ping','Net'],def:[true,true,false,false,false]},
  hoverDelay:{label:'Hover delay',ctl:'step',def:120,min:0,max:600,step:20,fmt:v=>v+' ms'},
  agendaPeek:{label:'Agenda peek',ctl:'toggle',def:true},
  agendaLead:{label:'Agenda lead time',ctl:'step',def:10,min:0,max:60,step:5,fmt:v=>v+' min'},
  agendaDays:{label:'Agenda range',ctl:'step',def:7,min:1,max:30,step:1,fmt:v=>v+' days'},
  weekStart:{label:'Week starts on',ctl:'seg',opts:['Mon','Sun'],def:0},
  clock24h:{label:'Clock',ctl:'seg',opts:['12 h','24 h'],def:1},
  weatherPeek:{label:'Weather peek',ctl:'toggle',def:true},
  weatherUnits:{label:'Temperature',ctl:'seg',opts:['°C','°F'],def:0},
  uiScale:{label:'Island size',ctl:'step',def:100,min:80,max:150,step:5,fmt:v=>v+'%'},
  textScale:{label:'Text size',ctl:'step',def:100,min:80,max:150,step:5,fmt:v=>v+'%'},
  fps:{label:'Frame rate',ctl:'seg',opts:['30','60','120'],def:1},
  netSpeed:{label:'Live network speed',ctl:'toggle',def:true},
  autostart:{label:'Start with Windows',ctl:'toggle',def:true},
  configFile:{label:'Config file',ctl:'buttons',opts:['Open','Reload']},
  sounds:{label:'Sounds',ctl:'toggle',def:true},
  soundVolume:{label:'Volume',ctl:'step',def:70,min:0,max:100,step:5,fmt:v=>v+'%'},
  soundPack:{label:'Sound pack',ctl:'seg',opts:['Soft','Glass','Retro'],def:0},
  uiSounds:{label:'UI sounds',ctl:'toggle',def:true},
  eventSounds:{label:'Event sounds',ctl:'chips',opts:['Notify','Power','Copy','BT'],def:[true,true,true,true]},
  alarmTone:{label:'Timer alarm',ctl:'seg',opts:['Off','Chime','Beep','Bell'],def:1},
  alarmRepeat:{label:'Alarm repeat',ctl:'seg',opts:['Once','3×','Loop'],def:0},
  soundFiles:{label:'Own sounds (.wav)',ctl:'buttons',opts:['Folder','Reload']},
  shelfMode:{label:'Shelf keeps',ctl:'seg',opts:['Links','Copies'],def:0},
  shelfExpire:{label:'Shelf clears',ctl:'seg',opts:['Never','1 h','1 d','Quit'],def:0},
  nearbyPin:{label:'Nearby PIN',ctl:'text',def:'',hint:'4 digits'},
  nearbyFolder:{label:'Received files',ctl:'text',def:'',hint:'Downloads\\Notch'},
  nearbyReceive:{label:'Accept incoming files',ctl:'toggle',def:true},
};
const CATS = [
  {name:'Look',title:'Look & feel'},{name:'General',title:'General'},{name:'Peeks',title:'Peeks',grid:true},
  {name:'Sounds',title:'Sounds'},{name:'Focus',title:'Focus & games'},{name:'Data',title:'Data'},
];
const CFG = {}; Object.keys(ROWDEFS).forEach(k=>{ const d=ROWDEFS[k].def; CFG[k] = Array.isArray(d)? d.slice() : d; });
function catRows(i){
  switch(CATS[i].name){
    case 'Look': return ['style','uiScale','textScale','accent','albumArt','equalizer'];
    case 'General': return ['expandOn','hoverDelay','fps','agendaPeek','agendaLead','agendaDays','weekStart','clock24h','weatherPeek','weatherUnits','autostart','configFile'];
    case 'Peeks': return ['autoPeek','powerAlerts','notifications','volumePeek','brightnessPeek','lockPeek','btPeek','privacyDot','downloadPeek','wifiPeek','shelfPeek'];
    case 'Sounds': return CFG.sounds ? ['sounds','soundVolume','soundPack','uiSounds','eventSounds','alarmTone','alarmRepeat','soundFiles'] : ['sounds'];
    case 'Focus': return CFG.fullscreenMode===1 ? ['dnd','hideFullscreen','fullscreenMode','gameFrames','gameSystem'] : ['dnd','hideFullscreen','fullscreenMode'];
    default: return ['nearbyPin','nearbyFolder','nearbyReceive','clipImages','privacy','historySize','netSpeed','shelfMode','shelfExpire'];
  }
}
function catSummary(i){
  switch(CATS[i].name){
    case 'Look': return `${CFG.style?'Island':'Notch'} · ${CFG.accent?'custom':'auto'}`;
    case 'General': return `${CFG.expandOn?'Click':'Hover'} · ${ROWDEFS.fps.opts[CFG.fps]} fps`;
    case 'Peeks': { const ids=catRows(2); return `${ids.filter(k=>CFG[k]).length} of ${ids.length} on`; }
    case 'Sounds': return CFG.sounds ? `${ROWDEFS.soundPack.opts[CFG.soundPack]} · ${CFG.soundVolume}%` : 'Off';
    case 'Focus': return `DND ${['off','on','games'][CFG.dnd]} · ${CFG.fullscreenMode?'bar':'hide'}`;
    default: return `${CFG.historySize} clips · ${CFG.clipImages?'images':'text'}`;
  }
}
const CTL_H = 20, SROW_H = 28, SVIS = 4;
function subRects(def,right,y){
  const ty = y + (SROW_H-CTL_H)/2, out=[];
  switch(def.ctl){
    case 'toggle': out.push({x:right-36,y:ty,w:36,h:CTL_H}); break;
    case 'seg': { const w = def.opts.every(o=>o.length<=3)?38:56; const x0=right-w*def.opts.length;
      def.opts.forEach((_,i)=>out.push({x:x0+i*w,y:ty,w,h:CTL_H})); break; }
    case 'chips': { const n=def.opts.length, x0=right-42*n; for(let i=0;i<n;i++) out.push({x:x0+i*42,y:ty,w:42,h:CTL_H}); break; }
    case 'swatch': { const x0=right-140; for(let i=0;i<7;i++) out.push({x:x0+i*20,y:ty,w:20,h:CTL_H}); break; }
    case 'step': out.push({x:right-96,y:ty,w:24,h:CTL_H}); out.push({x:right-24,y:ty,w:24,h:CTL_H}); break;
    case 'buttons': { const n=def.opts.length, x0=right-(60*n+6*(n-1)); for(let i=0;i<n;i++) out.push({x:x0+i*66,y:ty,w:60,h:CTL_H}); break; }
    case 'text': out.push({x:right-150,y:ty,w:150,h:CTL_H}); break;
  }
  return out;
}
const GRID_W=134, GRID_H=25;
function gridRect(i){ const c=G.content; return {x:c.x+(i%3)*(GRID_W+7), y:c.y+Math.floor(i/3)*(GRID_H+4), w:GRID_W, h:GRID_H}; }
function cardRect(i){ const c=G.content; return {x:c.x+(i%3)*142, y:c.y+Math.floor(i/3)*60, w:132, h:52}; }
const SET_RIGHT = G.content.x + G.content.w - 8;

// ---- state ---------------------------------------------------------------------------------
const TRACKS = [
  {title:'Horizon (Extended Night Drive Mix)', artist:'Nova Field · Nightwave', dur:222, c:['#ff9472','#5b3a9e']},
  {title:'Glass Tide', artist:'Aurelia Vance · Low Season', dur:187, c:['#5ee7df','#3a4ea8']},
  {title:'Paper Lanterns', artist:'Hoshi & The Quiet · Evenings', dur:241, c:['#f6d365','#e2457a']},
];
const EVENTS = {0:[['15:30','Design review'],['18:00','Gym']],1:[['09:00','Flight to Lisbon']],3:[['11:15','Dentist']],6:[['19:30','Dinner with Mia']],9:[['10:00','Sprint planning']]};
const APPS = ['Google Chrome','Firefox','Microsoft Edge','Visual Studio Code','Spotify','Discord','Steam','Notepad','Windows Terminal','Calculator','File Explorer','Paint','Slack','Obsidian','OBS Studio'];
const FILES = [['Q3 Reports','Documents · folder'],['Q3 Report.xlsx','Documents'],['invite.png','Pictures'],['resume.pdf','Documents'],['budget-2026.xlsx','Documents'],['notes.txt','Desktop'],['vacation.jpg','Pictures'],['notch-island.exe','Downloads'],['holiday plans.docx','Documents']];
const EMOJI = [['party','🥳'],['tada','🎉'],['fire','🔥'],['heart','❤️'],['rocket','🚀'],['smile','😄'],['laugh','😂'],['thumbsup','👍'],['eyes','👀'],['sparkles','✨'],['check','✅'],['cry','😭'],['think','🤔'],['coffee','☕'],['pizza','🍕'],['cat','🐱'],['dog','🐶'],['star','⭐'],['sun','☀️'],['moon','🌙'],['wave','👋'],['clap','👏'],['100','💯'],['bug','🐛'],['crab','🦀'],['island','🏝️'],['music','🎵'],['warning','⚠️'],['pray','🙏']];
const DEVICES = [{name:'Sala-Lander Phone',meta:'Encrypted · Android'},{name:'Studio-PC',meta:'Encrypted · Windows'}];

const S = {
  now:0, expanded:false, pinned:false, tab:0, lauOpen:false, scat:null, sscroll:0, saved:0,
  sw:new Spring(COLLAPSED.w,380,0.80), sh:new Spring(COLLAPSED.h,340,0.66), peekS:new Spring(0,300,1.0), tabS:new Spring(0,320,0.85),
  gauge:[new Spring(0.30,110,1),new Spring(0.40,110,1),new Spring(0.55,110,1)], gaugeAt:0,
  peek:null, ptr:{in:false,lx:0,ly:0,touch:false}, hover:null, edit:null, flash:{}, vol:0.78,
  media:{i:0,playing:true,pos:41},
  clip:[{kind:'link',text:'https://docs.rs/tiny-skia/latest',host:'docs.rs',rest:'/tiny-skia/latest',pinned:false},
        {kind:'color',text:'#7AA8FF',rgb:'rgb(122, 168, 255)',pinned:false},
        {kind:'text',text:'ship the clipboard search box',pinned:true}],
  clipQ:'', clipScroll:0,
  tasks:[{text:'Call Anna',due:'17:00',state:'soon',done:false},{text:'Push release notes',due:'20:00',state:'later',done:false},{text:'Renew domain',due:'',state:'',done:true}],
  taskInput:'', taskScroll:0,
  timer:{mode:0,total:300,left:300,running:false,endAt:0,sw0:0,swAcc:0},
  agendaView:'list', agendaSel:new Date().getDate(), agendaMonth:new Date().getMonth(), agendaYear:new Date().getFullYear(),
  shelf:[], dragOver:false, ask:{active:false,from:'Sala-Lander Phone',files:2,mb:4.1}, send:null, dragging:false,
  lau:{q:'',sel:0,scroll:0,items:[],lines:[]},
  hoverT:null, leaveT:null, kick:0,
};
let H = {};            // host callbacks (toast, onAccent, ...)

function setAccent(i){
  CFG.accent = i;
  ACCENT = i===0 ? ACCENTS[0] : ACCENTS[i-1];
  if(H.onAccent) H.onAccent(ACCENT);
}
function applyCfg(){
  TS = CFG.textScale/100;
}
function saveFlash(){ S.saved = 1; try{ localStorage.setItem('notch-island-cfg', JSON.stringify(CFG)); }catch(e){} }
function loadCfg(){
  try{ const j = JSON.parse(localStorage.getItem('notch-island-cfg')||'null'); if(j) Object.keys(j).forEach(k=>{ if(k in CFG) CFG[k]=j[k]; }); }catch(e){}
  setAccent(CFG.accent||0); applyCfg();
}

// ---- sound (WebAudio, only after a user gesture) -------------------------------------------
let AC=null;
function audio(){ try{ if(!AC) AC = new (window.AudioContext||window.webkitAudioContext)(); if(AC.state==='suspended') AC.resume(); }catch(e){} return AC; }
function tone(freq, t0, dur, vol, type){
  const ac = AC; if(!ac) return;
  const o=ac.createOscillator(), g=ac.createGain();
  o.type=type; o.frequency.value=freq; const v=vol*(CFG.soundVolume/100)*0.25;
  g.gain.setValueAtTime(0.0001,ac.currentTime+t0); g.gain.exponentialRampToValueAtTime(Math.max(v,0.0002),ac.currentTime+t0+0.01);
  g.gain.exponentialRampToValueAtTime(0.0001,ac.currentTime+t0+dur);
  o.connect(g); g.connect(ac.destination); o.start(ac.currentTime+t0); o.stop(ac.currentTime+t0+dur+0.02);
}
function packType(){ return ['sine','triangle','square'][CFG.soundPack]||'sine'; }
function uiClick(){ if(!CFG.sounds||!CFG.uiSounds||!AC) return; tone(CFG.soundPack===1?1320:880,0,0.05,0.6,packType()); }
function eventSound(bit){ if(!CFG.sounds||!AC||!CFG.eventSounds[bit]) return; tone(660,0,0.12,0.8,packType()); tone(990,0.1,0.16,0.8,packType()); }
function alarm(){
  if(!CFG.sounds||CFG.alarmTone===0) return; audio();
  const reps = CFG.alarmRepeat===0?1:CFG.alarmRepeat===1?3:6;
  const base = CFG.alarmTone===1?[784,988,1175]:CFG.alarmTone===2?[1000,1000]:[523,659,784,1047];
  for(let r=0;r<reps;r++) base.forEach((f,i)=>tone(f, r*0.9+i*0.16, 0.22, 1, CFG.alarmTone===2?'square':packType()));
}

// ---- peeks ----------------------------------------------------------------------------------
const PEEKS = {
  power:{kind:'power',level:0.19,line1:'Low battery',line2:'19% remaining',gate:'powerAlerts',bit:1},
  volume:{kind:'volume',level:0.78,line1:'Volume',line2:'78%',gate:'volumePeek'},
  task:{kind:'task',due:true,line1:'Task due soon',line2:'Call Anna · 17:00',gate:null},
  notification:{kind:'notification',line1:'Slack',line2:'Message from Mia · 2 new',gate:'notifications',bit:0,dnd:true},
  download:{kind:'download',line1:'Downloading',line2:'notch-island.exe · 64%',gate:'downloadPeek'},
  lock:{kind:'lock',tabIcon:-1,glyph:'A',line1:'Caps Lock',line2:'On',gate:'lockPeek'},
  bt:{kind:'bt',glyph:'B',line1:'Bluetooth',line2:'AirPods connected',gate:'btPeek',bit:3},
  wifi:{kind:'wifi',glyph:'W',line1:'Wi-Fi',line2:'Connected · Home 5G',gate:'wifiPeek'},
};
function peek(kind, info, force){
  const base = info || PEEKS[kind]; if(!base) return;
  if(!force && base.gate && !CFG[base.gate]) return;
  if(base.dnd && CFG.dnd===1) return;
  let pk = Object.assign({}, base);
  if(kind==='volume'){ S.vol = [0.78,0.55,0.9,0.35][(S.volI=(S.volI||0)+1)%4]; pk.level=S.vol; pk.line2=Math.round(S.vol*100)+'%'; }
  audio(); if(base.bit!=null) eventSound(base.bit);
  S.peek = {info:pk, until:S.now + (pk.dur||2.4)};
}
function toast(line1,line2,tabIcon,glyph){
  S.peek = {info:{kind:'info',line1,line2:line2||'',tabIcon:tabIcon==null?null:tabIcon,glyph:glyph||null}, until:S.now+2.2};
}

// ---- expansion ------------------------------------------------------------------------------
function expand(tab){
  if(S.lauOpen) return;
  S.expanded = true; if(tab!=null) S.tab = tab; S.kick = S.now+1;
}
function collapse(){ if(S.pinned) return; S.expanded=false; stopEdit(); S.kick=S.now+1; }
function openLauncher(q){
  audio(); S.expanded=false; S.lauOpen=true; S.lau.q=q||''; S.lau.sel=0; S.lau.scroll=0; lauUpdate();
  startEdit('lau', S.lau.q);
}
function closeLauncher(){ S.lauOpen=false; stopEdit(); }

// ---- hidden input (text editing) -------------------------------------------------------------
let INP=null;
function startEdit(k, val, extra){
  S.edit = Object.assign({k}, extra||{});
  if(INP){ INP.value = val||''; try{ INP.focus({preventScroll:true}); }catch(e){} }
}
function stopEdit(){ S.edit=null; if(INP){ try{ INP.blur(); }catch(e){} } }
function onInput(){
  if(!S.edit) return; const v = INP.value;
  switch(S.edit.k){
    case 'lau': S.lau.q = v.slice(0,80); lauUpdate(); break;
    case 'clipq': S.clipQ = v; S.clipScroll=0; break;
    case 'task': S.taskInput = v.slice(0,80); break;
    case 'set': { CFG[S.edit.id] = v.slice(0,S.edit.id==='nearbyPin'?6:40); } break;
  }
}
function onInputKey(e){
  if(!S.edit) return; const k=S.edit.k;
  if(k==='lau'){
    if(e.key==='Escape'){ closeLauncher(); e.preventDefault(); }
    else if(e.key==='ArrowDown'){ lauMove(1); e.preventDefault(); }
    else if(e.key==='ArrowUp'){ lauMove(-1); e.preventDefault(); }
    else if(e.key==='Tab'){ lauMove(e.shiftKey?-1:1); e.preventDefault(); }
    else if(e.key==='ArrowRight' && S.lau.items[S.lau.sel] && S.lau.items[S.lau.sel].sec==='emoji' && INP.selectionStart===INP.value.length){ lauMove(1); e.preventDefault(); }
    else if(e.key==='ArrowLeft' && S.lau.items[S.lau.sel] && S.lau.items[S.lau.sel].sec==='emoji' && INP.selectionStart===0){ lauMove(-1); e.preventDefault(); }
    else if(e.key==='Enter'){ lauExec(S.lau.sel); e.preventDefault(); }
  } else if(k==='task'){
    if(e.key==='Enter'){ addTask(S.taskInput); S.taskInput=''; INP.value=''; e.preventDefault(); }
    else if(e.key==='Escape'){ S.taskInput=''; stopEdit(); }
  } else if(k==='clipq'){
    if(e.key==='Escape'||e.key==='Enter'){ if(e.key==='Escape'){ S.clipQ=''; } stopEdit(); }
  } else if(k==='set'){
    if(e.key==='Enter'||e.key==='Escape'){ saveFlash(); stopEdit(); }
  }
}

// ---- clipboard -------------------------------------------------------------------------------
function classifyClip(t){
  t = t.trim();
  let m;
  if((m=t.match(/^#([0-9a-f]{6})$/i))){ const n=parseInt(m[1],16); return {kind:'color',text:t.toUpperCase(),rgb:`rgb(${n>>16}, ${(n>>8)&255}, ${n&255})`,col:[n>>16,(n>>8)&255,n&255]}; }
  if((m=t.match(/^https?:\/\/([^\/\s]+)(\S*)$/i))) return {kind:'link',text:t,host:m[1],rest:m[2]};
  return {kind:'text',text:t.replace(/\s+/g,' ')};
}
function addClip(t, silent){
  t = (t||'').trim(); if(!t) return;
  const e = classifyClip(t); e.pinned=false;
  const i = S.clip.findIndex(x=>x.text===e.text); if(i>=0){ e.pinned=S.clip[i].pinned; S.clip.splice(i,1); }
  S.clip.unshift(e);
  const pins = S.clip.filter(x=>x.pinned), rest = S.clip.filter(x=>!x.pinned);
  S.clip = pins.concat(rest).slice(0, CFG.historySize);
  S.clipScroll = 0;
  if(!silent && CFG.autoPeek){ peek('copy',{kind:'copy',tabIcon:2,line1:'Copied',line2:(e.kind==='color'?e.text:e.kind==='link'?e.host:e.text.slice(0,34)),gate:'autoPeek',bit:2}); }
}
function clipFiltered(){
  const q = S.clipQ.trim().toLowerCase();
  const out=[]; S.clip.forEach((e,i)=>{ if(!q || e.text.toLowerCase().includes(q)) out.push(i); });
  return out;
}
function copyText(t){ try{ navigator.clipboard.writeText(t).catch(()=>{}); }catch(e){} }

// ---- tasks -------------------------------------------------------------------------------------
function addTask(txt){
  txt=(txt||'').trim(); if(!txt) return;
  let due='',state='later';
  let m = txt.match(/\s+due\s+(\d{1,2}:\d{2}|tomorrow)$/i);
  if(m){ due = m[1].toLowerCase()==='tomorrow' ? 'Tomorrow' : m[1]; txt = txt.slice(0,m.index).trim(); }
  S.tasks.unshift({text:txt,due,state:due?'later':'',done:false});
}

// ---- timer ----------------------------------------------------------------------------------
function timerSecs(){ const t=S.timer; if(t.mode===0) return t.running ? Math.max(0,(t.endAt-S.now)) : t.left; return t.running ? t.swAcc + (S.now-t.sw0) : t.swAcc; }
function timerToggle(){
  const t=S.timer; audio();
  if(t.mode===0){
    if(t.running){ t.left = Math.max(0,t.endAt-S.now); t.running=false; }
    else { if(t.left<=0) t.left=t.total; t.endAt = S.now + t.left; t.running=true; }
  } else {
    if(t.running){ t.swAcc += S.now-t.sw0; t.running=false; } else { t.sw0=S.now; t.running=true; }
  }
}
function timerSet(total,keepRun){
  const t=S.timer; total=clamp(total,60,10800); t.total=total; t.left=total;
  if(t.running && t.mode===0) t.endAt = S.now+total;
}
function timerAdjust(dm){
  const t=S.timer; if(t.mode!==0) return;
  const cur = timerSecs(); const nv = clamp(Math.round(cur/60)*60 + dm*60, 60, 10800);
  t.total = Math.max(t.total, nv); t.left = nv; if(t.running) t.endAt = S.now+nv; else t.left = nv;
  if(!t.running) t.total = nv;
}
function timerReset(){ const t=S.timer; t.running=false; t.left=t.total; t.swAcc=0; }

// ---- agenda -----------------------------------------------------------------------------------
function fmtTod(s){ // "15:30" -> per Clock setting
  if(CFG.clock24h) return s; const [h,m]=s.split(':').map(Number); const ap=h>=12?'PM':'AM'; return `${((h+11)%12)+1}:${String(m).padStart(2,'0')} ${ap}`;
}
function agendaList(){
  const out=[]; const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const today=new Date();
  for(let off=0; off<=CFG.agendaDays && out.length<3; off++){
    const ev=EVENTS[off]; if(!ev) continue;
    const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()+off);
    const label = off===0?'Today':off===1?'Tomorrow':days[d.getDay()];
    ev.forEach((e,k)=>{ if(out.length<3) out.push({day:k===0?label:'',time:fmtTod(e[0]),title:e[1],running:off===0&&k===0}); });
  }
  return out;
}
function temp(c){ return CFG.weatherUnits ? Math.round(c*9/5+32)+'°' : c+'°'; }
function monthCells(){
  const y=S.agendaYear, m=S.agendaMonth; const first=new Date(y,m,1);
  const startDow = (first.getDay() + (CFG.weekStart?0:6))%7; const dim=new Date(y,m+1,0).getDate();
  const cells=[]; for(let i=0;i<startDow;i++) cells.push(null);
  const now=new Date();
  for(let d=1;d<=dim;d++){
    const off = Math.round((new Date(y,m,d) - new Date(now.getFullYear(),now.getMonth(),now.getDate()))/864e5);
    cells.push({day:d,today:off===0,events:(EVENTS[off]||[]).length,off});
  }
  return cells;
}

// ---- shelf -----------------------------------------------------------------------------------
function addTile(item){
  const t = {label:item.label,size:item.size,color:item.color,icon:item.icon,pop:new Spring(0,520,0.55)};
  t.pop.setTarget(1); S.shelf.push(t); if(S.shelf.length>4) S.shelf.shift();
}
function startSend(dev){
  if(!S.shelf.length){ toast('Shelf is empty','Drop a file on the island first',6); return; }
  S.send = {dev, t0:S.now, label:S.shelf[S.shelf.length-1].label};
}

// ---- launcher engine ---------------------------------------------------------------------------
function numFmt(v){ if(!isFinite(v)) return null; const r=Math.round(v*1e6)/1e6; return String(r); }
const UNITS = {
  km:['len',1000],m:['len',1],cm:['len',0.01],mi:['len',1609.344],miles:['len',1609.344],mile:['len',1609.344],ft:['len',0.3048],yd:['len',0.9144],
  kg:['mass',1],g:['mass',0.001],lb:['mass',0.45359237],lbs:['mass',0.45359237],oz:['mass',0.028349523],
  l:['vol',1],ml:['vol',0.001],gal:['vol',3.785411784],
  kmh:['spd',1],mph:['spd',1.609344],
};
function convert(n,a,b){
  const tc={c:1,f:1,k:1};
  if(a in tc && b in tc){ let c = a==='c'?n : a==='f'?(n-32)*5/9 : n-273.15; const r = b==='c'?c : b==='f'?c*9/5+32 : c+273.15; return [r,b.toUpperCase()==='K'?'K':'°'+b.toUpperCase()]; }
  const ua=UNITS[a], ub=UNITS[b]; if(!ua||!ub||ua[0]!==ub[0]) return null;
  return [n*ua[1]/ub[1], b];
}
function calc(q){
  let s=q.trim().toLowerCase().replace(/°/g,''); if(!s||s.length>60) return null;
  let m=s.match(/^(-?[\d.,]+)\s*([a-z]+)\s*(?:in|to|->|=)\s*([a-z]+)$/);
  if(m){ const r=convert(parseFloat(m[1].replace(',','.')),m[2],m[3]); if(r){ const v=numFmt(r[0]); return v&&{res:`${v} ${r[1]}`,copy:v,expr:q.trim()}; } }
  if(!/^[\d\s+\-*/().,%^a-z]+$/.test(s) || !/\d|pi/.test(s)) return null;
  if(!/[+\-*/^%]|sqrt|sin|cos|tan|log|ln|abs|pi/.test(s)) return null;
  if(/^[\d.,\s]+$/.test(s)) return null;
  const MAP={sqrt:'Math.sqrt',sin:'Math.sin',cos:'Math.cos',tan:'Math.tan',log:'Math.log10',ln:'Math.log',abs:'Math.abs',round:'Math.round',pi:'Math.PI',e:'Math.E'};
  let bad=false;
  let e=s.replace(/,/g,'.').replace(/\^/g,'**').replace(/(\d+(?:\.\d+)?)%/g,'($1/100)').replace(/[a-z]+/g,w=>{ if(MAP[w]) return MAP[w]; bad=true; return w; });
  if(bad) return null;
  try{ const v=Function('"use strict";return ('+e+')')(); if(typeof v!=='number'||!isFinite(v)) return null; const f=numFmt(v); return f&&{res:f,copy:f,expr:q.trim()}; }catch(_){ return null; }
}
function lauItems(q){
  const items=[]; const raw=q; q=q.trim(); const lq=q.toLowerCase();
  const it=(sec,title,detail,verb,act)=>items.push({sec,title,detail:detail||'',verb,act});
  if(!q){
    [['sqrt(16)+1','Calculator','2*21, 5 km in miles, 20 c in f'],['chrome','Apps','launch anything installed'],['q3','Files','find a file or folder'],
     [':party','Emoji','search, Enter to paste'],['> timer 5','Commands','note, timer, settings, dnd'],['maps brussels','Web','yt, maps, wiki, gh …'],['send phone q3','Send','to a Nearby device']]
      .forEach(([s,t,d])=>it('try',s,t+'  ·  '+d,'Try',()=>{ S.lau.q=s; INP.value=s; lauUpdate(); }));
    return items;
  }
  if(q[0]==='>'){
    const body=q.slice(1).trim(), parts=body.split(/\s+/), cmd=(parts[0]||'').toLowerCase(), arg=body.slice(cmd.length).trim();
    const cmds=[
      ['note','Add note',arg||'type a note after it','Save',()=>{ if(arg){ addTask(arg); toast('Note saved','Added to Tasks',4); } else return true; }],
      ['task','Add task',arg||'task text, "due 17:00" optional','Save',()=>{ if(arg){ addTask(arg); toast('Task added',arg.slice(0,34),4); } else return true; }],
      ['timer','Start timer',arg?arg+' min':'minutes after it','Start',()=>{ const n=parseFloat(arg); if(n>0){ S.timer.mode=0; timerSet(n*60); timerReset(); timerToggle(); toast('Timer started',n+' min',3); } else return true; }],
      ['settings','Open Settings','','Open',()=>{ closeLauncher(); expand(7); return 'keep'; }],
      ['dnd','Do not disturb',arg||'on / off','Toggle',()=>{ CFG.dnd = /off/.test(arg)?0:1; saveFlash(); toast('Do not disturb',CFG.dnd?'On':'Off'); }],
      ['pin','Pin the island','','Toggle',()=>{ S.pinned=!S.pinned; toast('Island',S.pinned?'Pinned':'Unpinned'); }],
    ].filter(c=>!cmd||c[0].startsWith(cmd));
    cmds.forEach(c=>it('cmd',c[1],c[2],c[3],c[4]));
    return items;
  }
  if(q[0]===':'){
    const k=lq.slice(1).trim(); const hits=EMOJI.filter(e=>!k||e[0].includes(k)).slice(0,12);
    hits.forEach(e=>it('emoji',e[1],e[0],'Paste',()=>{ copyText(e[1]); toast('Copied '+e[1],e[0],1); }));
    return items;
  }
  const c=calc(q); if(c) it('calc','= '+c.res,c.expr,'Copy',()=>{ copyText(c.copy); addClip(c.copy,true); toast('Copied',c.copy,1); });
  const web={yt:['YouTube','https://www.youtube.com/results?search_query='],maps:['Maps','https://www.google.com/maps/search/'],wiki:['Wikipedia','https://en.wikipedia.org/w/index.php?search='],gh:['GitHub','https://github.com/search?q='],g:['Google','https://www.google.com/search?q=']};
  const w=lq.match(/^(yt|maps|wiki|gh|g)\s+(.+)$/);
  let sendQ=null; const sm=lq.match(/^send\s+(\S+)(?:\s+(.+))?$/);
  if(sm){
    const dev=DEVICES.find(d=>d.name.toLowerCase().includes(sm[1])); const what=sm[2];
    if(dev){
      const file = what ? FILES.find(f=>f[0].toLowerCase().includes(what)) : null;
      it('send','Send to '+dev.name, file?file[0]:(S.shelf.length?S.shelf[S.shelf.length-1].label:'type a file name'),'Send',()=>{
        if(file && !S.shelf.length){ addTile({label:file[0],size:'—',color:[122,168,255],icon:/folder/.test(file[1])?'folder':'file'}); }
        startSend(dev); toast('Sending…',dev.name,6); });
    }
  }
  const apps=APPS.filter(a=>a.toLowerCase().includes(lq)).sort((a,b)=>(a.toLowerCase().startsWith(lq)?0:1)-(b.toLowerCase().startsWith(lq)?0:1)).slice(0,5);
  apps.forEach(a=>it('apps',a,'Application','Open',()=>toast('Opening '+a,'(demo: nothing launches on this page)',null,a[0])));
  if(lq.length>=2){ FILES.filter(f=>f[0].toLowerCase().includes(lq)).slice(0,4).forEach(f=>it('files',f[0],f[1],'Open',()=>toast('Opening '+f[0],f[1],6))); }
  if(w){ const [n,u]=web[w[1]]; it('web','Search '+n+' for “'+w[2]+'”',w[1]+' '+w[2],'Browse',()=>window.open(u+encodeURIComponent(w[2]),'_blank','noopener')); }
  else if(!c && !items.some(x=>x.sec==='send')){ it('web','Search the web for “'+q+'”','Google','Browse',()=>window.open('https://www.google.com/search?q='+encodeURIComponent(q),'_blank','noopener')); }
  return items;
}
const SEC_ORDER=['try','send','calc','apps','files','web','cmd','emoji'];
const SEC_TITLE={try:'Try it',calc:'Calculator',apps:'Apps',files:'Files',web:'Web',cmd:'Commands',emoji:'Emoji',send:'Send'};
function lauUpdate(){
  const L=S.lau; let items=lauItems(L.q);
  items.sort((a,b)=>SEC_ORDER.indexOf(a.sec)-SEC_ORDER.indexOf(b.sec));
  L.items=items; L.sel=clamp(L.sel,0,Math.max(0,items.length-1));
  const lines=[]; let last=null;
  for(let i=0;i<items.length;i++){
    const t=items[i];
    if(t.sec!==last){ lines.push({t:'h',title:SEC_TITLE[t.sec]}); last=t.sec; }
    if(t.sec==='emoji'){ if((i-items.findIndex(x=>x.sec==='emoji'))%6===0){ lines.push({t:'e',first:i}); lines.push({t:'e2'}); } }
    else lines.push({t:'i',i});
  }
  if(items.length) lines.push({t:'hint'});
  L.lines=lines; lauScrollToSel();
}
function lineOfItem(i){ const L=S.lau; for(let k=0;k<L.lines.length;k++){ const l=L.lines[k]; if(l.t==='i'&&l.i===i) return k; if(l.t==='e'&&i>=l.first&&i<l.first+6) return k; } return 0; }
function lauScrollToSel(){
  const L=S.lau; const k=lineOfItem(L.sel); const span = L.items[L.sel]&&L.items[L.sel].sec==='emoji'?2:1;
  if(k<L.scroll) L.scroll=k; if(k+span>L.scroll+MAXLINES) L.scroll=k+span-MAXLINES;
  if(k<=1) L.scroll=0; L.scroll=clamp(L.scroll,0,Math.max(0,L.lines.length-MAXLINES));
}
function lauMove(d){ const L=S.lau; if(!L.items.length) return; L.sel=(L.sel+d+L.items.length)%L.items.length; lauScrollToSel(); }
function lauExec(i){
  const it=S.lau.items[i]; if(!it) return; audio(); uiClick();
  const r = it.act();
  if(r===true){ return; }       // needs more input (e.g. empty note): stay open
  if(it.sec==='try') return;
  if(r==='keep') return;
  closeLauncher();
}
function lauHeight(){
  const L=S.lau; if(!L.items.length) return HEADER_H + 34 + 6;
  return HEADER_H + Math.min(MAXLINES,L.lines.length)*LINE_H + PAD_B;
}
function lauLineRect(vi){ return {x:10,y:HEADER_H+vi*LINE_H+1,w:PANEL_W-20,h:LINE_H-2}; }
function lauEmojiRect(vi,col){ const b=lauLineRect(vi), gap=6, w=(b.w-gap*5)/6; return {x:b.x+col*(w+gap),y:b.y,w,h:LINE_H*2-2}; }
const LAU_SEARCH = {x:14,y:8,w:PANEL_W-28,h:28};

// ---- hit testing ---------------------------------------------------------------------------------
function hitTest(x,y){
  if(S.lauOpen){
    if(inR(LAU_SEARCH,x,y)) return {t:'lsearch'};
    const L=S.lau;
    for(let vi=0;vi<MAXLINES;vi++){
      const l=L.lines[L.scroll+vi]; if(!l) break;
      if(l.t==='i'){ if(inR(lauLineRect(vi),x,y)) return {t:'litem',i:l.i}; }
      else if(l.t==='e'){ for(let c=0;c<6;c++){ const i=l.first+c; if(i<L.items.length&&L.items[i].sec==='emoji'&&inR(lauEmojiRect(vi,c),x,y)) return {t:'litem',i}; } }
    }
    return null;
  }
  const tOpen = clamp01((S.sh.pos-COLLAPSED.h)/(EXPANDED.h-COLLAPSED.h));
  if(!S.expanded || tOpen<0.6) return null;
  for(let i=0;i<TAB_COUNT;i++) if(inR(G.tabs[i],x,y)) return {t:'tab',i};
  if(inR(infl(G.pin,2),x,y)) return {t:'pin'};
  if(inR(G.clear,x,y)){ const tp=S.tab; if(tp===2||tp===4||tp===5||tp===6||tp===7||tp===8) return {t:'clear'}; }
  const c=G.content;
  switch(S.tab){
    case 0: {
      const hmt=homeMediaTransport(HOME.media);
      if(inR(infl(hmt.prev,2),x,y)) return {t:'homeprev'};
      if(inR(infl(hmt.play,2),x,y)) return {t:'homeplay'};
      if(inR(infl(hmt.next,2),x,y)) return {t:'homenext'};
      if(inR(HOME.media,x,y)) return {t:'homecard',tab:1};
      if(inR(HOME.weather,x,y)) return {t:'homeweather'};
      if(inR(HOME.agenda,x,y)) return {t:'homecard',tab:6};
      if(inR(HOME.timer,x,y)) return {t:'homecard',tab:4};
      if(inR(HOME.shelf,x,y)) return {t:'homecard',tab:7};
      return null;
    }
    case 1: {
      if(inR(infl(G.prev,2),x,y)) return {t:'prev'}; if(inR(infl(G.next,2),x,y)) return {t:'next'};
      if(inR(infl(G.play,2),x,y)) return {t:'play'};
      if(inR({x:G.bar.x,y:G.bar.y-6,w:G.bar.w,h:G.bar.h+12},x,y)) return {t:'seek'};
      return null;
    }
    case 2: {
      if(!S.clip.length) return null;
      if(inR(G.search,x,y)) return {t:'csearch'};
      const f=clipFiltered(), ly0=c.y+28;
      if(y>=ly0 && y<c.y+c.h && x>=c.x-8 && x<c.x+c.w+8){ const p=Math.floor((y-ly0)/SROW_H+S.clipScroll); if(p>=0&&p<f.length) return {t:'crow',p,abs:f[p]}; }
      return null;
    }
    case 4: {
      for(let i=0;i<5;i++) if(S.timer.mode===0 && inR(G.t_presets[i],x,y)) return {t:'preset',i};
      if(S.timer.mode===0 && inR(G.t_minus,x,y)) return {t:'tminus'};
      if(S.timer.mode===0 && inR(G.t_plus,x,y)) return {t:'tplus'};
      if(inR(G.t_toggle,x,y)) return {t:'ttoggle'};
      if(inR(G.t_reset,x,y)) return {t:'treset'};
      if(inR(G.t_ring,x,y)) return {t:'tring'};
      return null;
    }
    case 5: {
      if(inR(G.search,x,y)) return {t:'tsearch'};
      const ly0=c.y+28; if(y>=ly0 && y<c.y+c.h){ const p=Math.floor((y-ly0)/SROW_H+S.taskScroll); if(p>=0&&p<S.tasks.length){ return (x>c.x+c.w-26)?{t:'tx',p}:{t:'trow',p}; } }
      return null;
    }
    case 6: {
      if(S.agendaView==='month'){
        const g=monthGeo(); for(let i=0;i<g.cells.length;i++){ if(g.cells[i] && inR(g.cellR(i),x,y)) return {t:'mday',i}; }
        if(inR(g.prev,x,y)) return {t:'mprev'}; if(inR(g.next,x,y)) return {t:'mnext'};
      }
      return null;
    }
    case 7: {
      if(S.ask.active){
        const card=SHELF_LEFT, bw=86,bh=22,by=card.y+card.h-bh-6;
        if(inR({x:card.x+8,y:by,w:bw,h:bh},x,y)) return {t:'accept'};
        if(inR({x:card.x+card.w-bw-8,y:by,w:bw,h:bh},x,y)) return {t:'decline'};
      } else {
        for(let i=0;i<S.shelf.length;i++){ if(inR({x:SHELF_LEFT.x+i*82,y:SHELF_LEFT.y,w:74,h:84},x,y)) return {t:'tile',i}; }
      }
      for(let i=0;i<DEVICES.length;i++){ if(inR({x:SHELF_RAIL.x,y:SHELF_RAIL.y+16+i*34/ 1,w:SHELF_RAIL.w,h:30},x,y)) return {t:'dev',i}; }
      return null;
    }
    case 8: {
      if(S.scat===null){ for(let i=0;i<6;i++) if(inR(cardRect(i),x,y)) return {t:'cat',i}; return null; }
      if(!inR(c,x,y)) return null;
      const ids=catRows(S.scat);
      if(CATS[S.scat].grid){ for(let i=0;i<ids.length;i++) if(inR(gridRect(i),x,y)) return {t:'sgrid',i,id:ids[i]}; return null; }
      const idx=Math.floor(S.sscroll+(y-c.y)/SROW_H); if(idx<0||idx>=ids.length) return null;
      const id=ids[idx], def=ROWDEFS[id], ry=c.y+(idx-S.sscroll)*SROW_H;
      const sr=subRects(def,SET_RIGHT,ry);
      for(let k=0;k<sr.length;k++) if(inR(sr[k],x,y)) return {t:'srow',idx,id,k};
      if(def.ctl==='toggle') return {t:'srow',idx,id,k:0,rowOnly:true};
      return {t:'srowbg',idx,id};
    }
  }
  return null;
}
function monthGeo(){
  const c=G.content, gw=c.w-136, cw=gw/7;
  const cells=monthCells(); const rows=Math.ceil(cells.length/7);
  const gy=c.y+28, rh=Math.min(15,(c.h-30)/rows);
  const g={cells,cw,rh,gy,prev:{x:c.x+gw-44,y:c.y,w:20,h:18},next:{x:c.x+gw-20,y:c.y,w:20,h:18},panel:{x:c.x+gw+10,y:c.y,w:126,h:c.h}};
  g.cellR=i=>({x:c.x+(i%7)*cw,y:gy+Math.floor(i/7)*rh,w:cw,h:rh});
  return g;
}

// ---- actions -------------------------------------------------------------------------------------
function cfgAction(h){
  const id=h.id, def=ROWDEFS[id]; uiClick();
  switch(def.ctl){
    case 'toggle': CFG[id]=!CFG[id]; break;
    case 'seg': CFG[id]=h.k; break;
    case 'swatch': setAccent(h.k); break;
    case 'chips': CFG[id][h.k]=!CFG[id][h.k]; break;
    case 'step': { const d=h.k===0?-def.step:def.step; CFG[id]=clamp(CFG[id]+d,def.min,def.max); break; }
    case 'buttons': toast(def.opts[h.k]+(id==='configFile'?' config file':' sounds folder'),'(demo: nothing to open here)'); break;
    case 'text': startEdit('set',CFG[id],{id}); return;
  }
  if(id==='textScale') applyCfg();
  if(id==='sounds'){ S.sscroll=0; }
  if(id==='soundPack'||id==='soundVolume'){ audio(); tone(880,0,0.12,1,packType()); }
  if(id==='alarmTone'&&CFG.alarmTone){ audio(); }
  saveFlash();
}
function onClick(h, e){
  audio();
  if(S.lauOpen){
    if(!h){ closeLauncher(); return; }
    if(h.t==='litem'){ S.lau.sel=h.i; lauExec(h.i); }
    else if(h.t==='lsearch'){ try{ INP.focus({preventScroll:true}); }catch(_){} }
    return;
  }
  if(!S.expanded){ return; }
  if(!h){ if(S.edit&&S.edit.k!=='lau') stopEdit(); return; }
  if(S.edit && !(h.t==='csearch'||h.t==='tsearch'||(h.t==='srow'&&S.edit.k==='set'))) stopEdit();
  switch(h.t){
    case 'tab': S.tab=h.i; uiClick(); break;
    case 'pin': S.pinned=!S.pinned; uiClick(); break;
    case 'clear':
      if(S.tab===2){ S.clip=S.clip.filter(x=>x.pinned); S.clipScroll=0; }
      else if(S.tab===4){ S.timer.mode=1-S.timer.mode; S.timer.running=false; S.timer.swAcc=0; S.timer.left=S.timer.total; }
      else if(S.tab===5){ S.tasks=S.tasks.filter(t=>!t.done); }
      else if(S.tab===6){ if(S.agendaView==='month') S.agendaView='list'; else { S.agendaView='month'; const n=new Date(); S.agendaMonth=n.getMonth(); S.agendaYear=n.getFullYear(); S.agendaSel=n.getDate(); } }
      else if(S.tab===7){ S.shelf=[]; }
      else if(S.tab===8){ S.scat=null; S.sscroll=0; }
      uiClick(); break;
    case 'prev': if(S.media.pos>3) S.media.pos=0; else { S.media.i=(S.media.i+2)%3; S.media.pos=0; } if(CFG.autoPeek) trackPeek(); break;
    case 'next': S.media.i=(S.media.i+1)%3; S.media.pos=0; break;
    case 'play': S.media.playing=!S.media.playing; break;
    case 'homeprev': if(S.media.pos>3) S.media.pos=0; else { S.media.i=(S.media.i+2)%3; S.media.pos=0; } if(CFG.autoPeek) trackPeek(); break;
    case 'homenext': S.media.i=(S.media.i+1)%3; S.media.pos=0; break;
    case 'homeplay': S.media.playing=!S.media.playing; break;
    case 'homecard': S.tab=h.tab; uiClick(); break;
    case 'homeweather': S.tab=6; uiClick(); break;
    case 'seek': { const f=clamp((e.lx-G.bar.x)/G.bar.w,0,1); S.media.pos=f*TRACKS[S.media.i].dur; break; }
    case 'csearch': startEdit('clipq',S.clipQ); break;
    case 'crow': { const en=S.clip[h.abs]; copyText(en.text); S.flash={k:'clip',i:h.abs,t:S.now}; break; }
    case 'preset': { S.timer.mode=0; timerSet([1,5,10,25,45][h.i]*60); break; }
    case 'tminus': timerAdjust(-1); break;
    case 'tplus': timerAdjust(1); break;
    case 'ttoggle': timerToggle(); break;
    case 'treset': timerReset(); break;
    case 'tsearch': startEdit('task',S.taskInput); break;
    case 'trow': { const t=S.tasks[h.p]; t.done=!t.done; break; }
    case 'tx': S.tasks.splice(h.p,1); break;
    case 'mprev': S.agendaMonth--; if(S.agendaMonth<0){ S.agendaMonth=11; S.agendaYear--; } S.agendaSel=1; break;
    case 'mnext': S.agendaMonth++; if(S.agendaMonth>11){ S.agendaMonth=0; S.agendaYear++; } S.agendaSel=1; break;
    case 'mday': S.agendaSel=monthCells()[h.i].day; break;
    case 'accept': S.ask.active=false; addTile({label:'invite.png',size:'340 KB',color:[122,168,255],icon:'file'}); peek('x',{kind:'info',tabIcon:7,line1:'Received',line2:'invite.png from '+S.ask.from}); S.expanded&&0; break;
    case 'decline': S.ask.active=false; break;
    case 'tile': S.shelf.splice(h.i,1); break;
    case 'dev': startSend(DEVICES[h.i]); break;
    case 'cat': S.scat=h.i; S.sscroll=0; uiClick(); break;
    case 'sgrid': case 'srow': if(!h.rowOnly||ROWDEFS[h.id].ctl==='toggle'){ cfgAction(h.t==='sgrid'?{id:h.id,k:0}:h); } break;
  }
}
function trackPeek(){ const t=TRACKS[S.media.i]; peek('track',{kind:'track',tabIcon:1,line1:t.title.slice(0,28),line2:t.artist.split(' · ')[0],gate:'autoPeek'}); }
function onAux(h,btn){
  if(!S.expanded||!h) return;
  if(h.t==='crow'){ if(btn===1){ S.clip.splice(h.abs,1); } else if(btn===2){ const en=S.clip[h.abs]; en.pinned=!en.pinned; S.clip=S.clip.filter(x=>x.pinned).concat(S.clip.filter(x=>!x.pinned)); } }
}
function onWheel(h,e,dy){
  if(!S.expanded) return false;
  const dir = dy>0?1:-1;
  if(h && h.t==='tab' || (S.ptr.ly<36 && S.ptr.ly>8)){ S.tab=clamp(S.tab+dir,0,8); return true; }
  switch(S.tab){
    case 1: { const n=clipFiltered().length; if(n>3){ S.clipScroll=clamp(S.clipScroll+dir*0.5,0,n-3); return true; } break; }
    case 3: if(h&&h.t==='tring'||h&&h.t==='ttoggle'||h&&h.t==='tminus'||h&&h.t==='tplus'){ timerAdjust(-dir); return true; } if(S.ptr.lx<130){ timerAdjust(-dir); return true; } break;
    case 4: { if(S.tasks.length>3){ S.taskScroll=clamp(S.taskScroll+dir*0.5,0,S.tasks.length-3); return true; } break; }
    case 7: { if(S.scat!==null && !CATS[S.scat].grid){ const n=catRows(S.scat).length; if(n>SVIS){ S.sscroll=clamp(S.sscroll+dir*0.5,0,n-SVIS); return true; } } break; }
  }
  return false;
}

// ===================================== pages ======================================================
function flashV(kind,i){ const f=S.flash; return (f&&f.k===kind&&f.i===i) ? Math.max(0,1-(S.now-f.t)/0.9) : 0; }
function scrollThumb(r,total,vis,scroll,a){
  if(total<=vis) return;
  const th=Math.max(16,r.h*vis/total), ty=r.y+(r.h-th)*clamp(scroll/(total-vis),0,1);
  return RR({x:r.x+r.w+2,y:ty,w:3,h:th},1.5,rgba(WHITE,0.22*a));
}
function searchBox(ph,val,focused,a,leftIcon){
  const r=G.search, cy=r.y+r.h/2; let s='';
  s+=RR(r,10,rgba(WHITE,(focused?0.14:0.08)*a));
  if(focused) s+=RS(infl(r,0.5),10.5,rgba(ACCENT,0.8*a),1);
  let tx=r.x+26;
  if(leftIcon==='+'){ s+=T('+',r.x+15,cy+5,16,REG,WHITE,0.55*a,'middle'); tx=r.x+28; } else s+=magnifier(r.x+14,cy,a);
  if(!val){ s+=T(ph,tx,cy+4,12,REG,WHITE,0.35*a); }
  else {
    const shown=tfit(val,12.5,REG,r.w-76); s+=T(shown,tx,cy+4,12.5,REG,WHITE,0.9*a);
    if(focused) { /* caret below */ }
    if(focused && leftIcon==='+') s+=T('Enter',r.x+r.w-24,cy+3.5,9.5,SEMI,WHITE,0.35*a,'middle');
  }
  if(focused && caretOn()){
    const shown=tfit(val||'',12.5,REG,r.w-76); const cx=lx(tx)+measureText(shown,12.5,REG)+D(1.5);
    s+=`<rect x="${cx}" y="${ly(cy-7)}" width="${D(1.3)}" height="${D(14)}" rx="${D(0.6)}" fill="${rgba(WHITE,0.8*a)}"/>`;
  }
  return s;
}
function pageHome(a){
  let s=''; const hv=S.hover&&S.hover.t, hvTab=S.hover&&S.hover.tab;
  const card=(r,hov)=>RR(r,16,rgba(WHITE,(hov?0.11:0.06)*a));
  const label=(r,txt)=>T(txt,r.x+12,r.y+16,10,SEMI,WHITE,0.45*a);

  // ---- Media card: full-height on the left ----
  const M=HOME.media, tr=TRACKS[S.media.i], art=homeMediaArt(M), hmt=homeMediaTransport(M);
  s+=card(M, hv==='homecard'&&hvTab===1);
  let m='';
  if(CFG.albumArt){
    m+=`<path d="${rrectPath(lx(art.x),ly(art.y),D(art.w),D(art.h),D(10))}" fill="url(#art1)" opacity="${a}"/>`;
    m+=`<circle cx="${lx(art.x)+D(art.w)*0.32}" cy="${ly(art.y)+D(art.h)*0.36}" r="${D(art.w)*0.22}" fill="rgba(255,255,255,0.18)" opacity="${a}"/>`;
    m+=`<circle cx="${lx(art.x)+D(art.w)*0.68}" cy="${ly(art.y)+D(art.h)*0.7}" r="${D(art.w)*0.30}" fill="rgba(0,0,0,0.18)" opacity="${a}"/>`;
  } else { m+=RR(art,10,rgba(WHITE,0.08*a)); m+=T('♪',art.x+art.w/2,art.y+art.h/2+5,16,REG,WHITE,0.4*a,'middle'); }
  const mtx=art.x+art.w+8, mtw=Math.max((M.x+M.w-12)-mtx,10);
  m+=T(tfit(tr.title,11.5,SEMI,mtw),mtx,art.y+11,11.5,SEMI,WHITE,a);
  m+=T(tfit(tr.artist,10,REG,mtw),mtx,art.y+23,10,REG,WHITE,0.55*a);
  m+=RR(hmt.bar,1.5,rgba(WHITE,0.14*a));
  const mf=clamp(S.media.pos/tr.dur,0,1);
  if(mf>0.002) m+=RR({x:hmt.bar.x,y:hmt.bar.y,w:Math.max(hmt.bar.w*mf,hmt.bar.h),h:hmt.bar.h},1.5,rgba(ACCENT,a));
  const pr=hmt.prev, pl=hmt.play, nx=hmt.next;
  if(hv==='homeprev'&&pr) m+=CI(pr.x+pr.w/2,pr.y+pr.h/2,pr.w/2+2,rgba(WHITE,0.10*a));
  if(hv==='homenext'&&nx) m+=CI(nx.x+nx.w/2,nx.y+nx.h/2,nx.w/2+2,rgba(WHITE,0.10*a));
  const glh=(cc,flip)=>{ const sx=flip?-1:1, mx=lx(cc.x)+D(cc.w)*0.5;
    return `<path d="M ${mx+sx*D(cc.w)*0.12} ${ly(cc.y)+D(cc.h)*0.2} L ${mx-sx*D(cc.w)*0.16} ${ly(cc.y)+D(cc.h)*0.5} L ${mx+sx*D(cc.w)*0.12} ${ly(cc.y)+D(cc.h)*0.8} Z M ${mx-sx*D(cc.w)*0.2} ${ly(cc.y)+D(cc.h)*0.2} L ${mx-sx*D(cc.w)*0.2} ${ly(cc.y)+D(cc.h)*0.8}" fill="none" stroke="${rgba(WHITE,0.95*a)}" stroke-width="${D(1.8)}" stroke-linejoin="round" stroke-linecap="round"/>`; };
  m+=glh(pr,false)+glh(nx,true);
  const hotplay=hv==='homeplay';
  m+=`<circle cx="${lx(pl.x)+D(pl.w)/2}" cy="${ly(pl.y)+D(pl.h)/2}" r="${D(pl.w)/2*(hotplay?1.08:1)}" fill="${rgba(WHITE,a)}"/>`;
  if(S.media.playing){
    m+=`<rect x="${lx(pl.x)+D(pl.w)*0.37}" y="${ly(pl.y)+D(pl.h)*0.32}" width="${D(pl.w)*0.1}" height="${D(pl.h)*0.36}" rx="${D(1)}" fill="rgba(0,0,0,${a})"/>`;
    m+=`<rect x="${lx(pl.x)+D(pl.w)*0.53}" y="${ly(pl.y)+D(pl.h)*0.32}" width="${D(pl.w)*0.1}" height="${D(pl.h)*0.36}" rx="${D(1)}" fill="rgba(0,0,0,${a})"/>`;
  } else {
    m+=`<path d="M ${lx(pl.x)+D(pl.w)*0.4} ${ly(pl.y)+D(pl.h)*0.3} L ${lx(pl.x)+D(pl.w)*0.7} ${ly(pl.y)+D(pl.h)*0.5} L ${lx(pl.x)+D(pl.w)*0.4} ${ly(pl.y)+D(pl.h)*0.7} Z" fill="rgba(0,0,0,${a})"/>`;
  }
  s+=clipped(M,m);

  // ---- Weather card ----
  const W=HOME.weather;
  s+=card(W, hv==='homeweather');
  s+=label(W,'Weather');
  { const sx=W.x+W.w-18, sy=W.y+16;
    s+=CI(sx,sy,7,rgba([255,204,90],0.9*a));
    for(let k=0;k<8;k++){ const ang=k*Math.PI/4;
      s+=`<line x1="${lx(sx)+D(9)*Math.cos(ang)}" y1="${ly(sy)+D(9)*Math.sin(ang)}" x2="${lx(sx)+D(12)*Math.cos(ang)}" y2="${ly(sy)+D(12)*Math.sin(ang)}" stroke="${rgba([255,204,90],0.75*a)}" stroke-width="${D(1.3)}" stroke-linecap="round"/>`; }
    const tstr=temp(10);
    s+=T(tstr,W.x+12,W.y+W.h-12,22,SEMI,WHITE,0.95*a);
    const tw=measureText(tstr,22,SEMI);
    s+=text(lx(W.x+12)+tw+D(8),ly(W.y+W.h-15),'Drizzle',10.5,SEMI,WHITE,0.7*a);
  }

  // ---- Agenda card: the next two events ----
  const A=HOME.agenda;
  s+=card(A, hv==='homecard'&&hvTab===6);
  s+=label(A,'Agenda');
  { const rows=agendaList().slice(0,2);
    if(!rows.length) s+=T('Nothing coming up',A.x+12,A.y+34,11,REG,WHITE,0.45*a);
    else rows.forEach((row,i)=>{
      const base=A.y+32+i*15;
      s+=T(row.time,A.x+12,base,10,REG,row.running?ACCENT:WHITE,(row.running?0.95:0.55)*a);
      s+=T(tfit(row.title,11,REG,A.x+A.w-12-(A.x+60)),A.x+60,base,11,REG,WHITE,0.9*a);
    });
  }

  // ---- Timer card ----
  const Tm=HOME.timer;
  s+=card(Tm, hv==='homecard'&&hvTab===4);
  s+=label(Tm,'Timer');
  { const t=S.timer, secs=timerSecs();
    const finished = t.mode===0 && secs<=0;
    const state = t.mode===0 ? (finished?'Time is up':t.running?'Running':'Paused') : (t.running?'Running':'Paused');
    const color = finished ? [255,159,10] : ACCENT;
    const base=Tm.y+Tm.h-12;
    s+=T(fmtClock(secs),Tm.x+12,base,16,SEMI,color,a);
    s+=text(lx(Tm.x+Tm.w-12),ly(base-2),state,10,REG,WHITE,0.5*a,'end');
  }

  // ---- Shelf card ----
  const Sh=HOME.shelf;
  s+=card(Sh, hv==='homecard'&&hvTab===7);
  s+=label(Sh,'Shelf');
  { const base=Sh.y+Sh.h-12;
    if(!S.shelf.length) s+=T('Empty',Sh.x+12,base,13,REG,WHITE,0.45*a);
    else s+=T(S.shelf.length===1?'1 item':S.shelf.length+' items',Sh.x+12,base,13,SEMI,WHITE,0.85*a);
  }
  return s;
}
function pageMedia(a){
  const tr=TRACKS[S.media.i]; let s='';
  const art=LR(G.art);
  if(CFG.albumArt){
    s+=`<path d="${rrectPath(art.x,art.y,art.w,art.h,D(14))}" fill="url(#art1)" opacity="${a}"/>`;
    s+=`<circle cx="${art.x+art.w*0.32}" cy="${art.y+art.h*0.36}" r="${art.w*0.22}" fill="rgba(255,255,255,0.18)" opacity="${a}"/>`;
    s+=`<circle cx="${art.x+art.w*0.68}" cy="${art.y+art.h*0.7}" r="${art.w*0.30}" fill="rgba(0,0,0,0.18)" opacity="${a}"/>`;
  } else {
    s+=RR(G.art,14,rgba(WHITE,0.08*a)); s+=T('♪',G.art.x+G.art.w/2,G.art.y+G.art.h/2+10,30,REG,WHITE,0.4*a,'middle');
  }
  const textX=lx(G.text_x), textW=D(G.text_w), titleY=ly(G.title_y);
  const tw=measureText(tr.title,16,SEMI);
  if(tw<=textW) s+=text(textX,titleY,tr.title,16,SEMI,WHITE,a);
  else{
    const cycle=tw-textW+D(40), off=S.media.playing||true ? Math.max(0,(S.now*42*SCALE)%(cycle*2)-cycle*0.35) : 0;
    const id='mq'+(++_cid);
    s+=`<clipPath id="${id}"><rect x="${textX}" y="${titleY-D(18)}" width="${textW}" height="${D(24)}"/></clipPath><g clip-path="url(#${id})">${text(textX-clamp(off,0,cycle),titleY,tr.title,16,SEMI,WHITE,a)}</g>`;
  }
  s+=text(textX,ly(G.artist_y),tr.artist,12.5,REG,WHITE,0.62*a);
  const bar=LR(G.bar);
  s+=`<path d="${rrectPath(bar.x,bar.y,bar.w,bar.h,D(2.5))}" fill="${rgba(WHITE,0.14*a)}"/>`;
  const f=clamp(S.media.pos/tr.dur,0,1);
  if(f>0.002){ const fw=Math.max(bar.w*f,bar.h); s+=`<path d="${rrectPath(bar.x,bar.y,fw,bar.h,D(2.5))}" fill="${rgba(ACCENT,a)}"/>`; }
  const ty=ly(G.time_y);
  s+=text(textX,ty,fmtClock(S.media.pos),10.5,REG,WHITE,0.5*a);
  s+=text(textX+textW,ty,fmtClock(tr.dur),10.5,REG,WHITE,0.5*a,'end');
  s+=text(textX+textW*0.5,ty,'Nightwave Player',10.5,REG,WHITE,0.28*a,'middle');
  const hv=S.hover&&S.hover.t;
  const pr=LR(G.prev), pl=LR(G.play), nx=LR(G.next);
  if(hv==='prev') s+=`<circle cx="${pr.x+pr.w/2}" cy="${pr.y+pr.h/2}" r="${pr.w*0.62}" fill="${rgba(WHITE,0.10*a)}"/>`;
  if(hv==='next') s+=`<circle cx="${nx.x+nx.w/2}" cy="${nx.y+nx.h/2}" r="${nx.w*0.62}" fill="${rgba(WHITE,0.10*a)}"/>`;
  const gl=(c,flip)=>{ const sx=flip?-1:1, mx=c.x+c.w*0.5;
    return `<path d="M ${mx+sx*c.w*0.12} ${c.y+c.h*0.2} L ${mx-sx*c.w*0.16} ${c.y+c.h*0.5} L ${mx+sx*c.w*0.12} ${c.y+c.h*0.8} Z M ${mx-sx*c.w*0.2} ${c.y+c.h*0.2} L ${mx-sx*c.w*0.2} ${c.y+c.h*0.8}" fill="none" stroke="${rgba(WHITE,0.95*a)}" stroke-width="${D(2.2)}" stroke-linejoin="round" stroke-linecap="round"/>`; };
  s+=gl(pr,false)+gl(nx,true);
  s+=`<circle cx="${pl.x+pl.w/2}" cy="${pl.y+pl.h/2}" r="${pl.w/2*(hv==='play'?1.06:1)}" fill="${rgba(WHITE,a)}"/>`;
  if(S.media.playing){
    s+=`<rect x="${pl.x+pl.w*0.37}" y="${pl.y+pl.h*0.32}" width="${pl.w*0.1}" height="${pl.h*0.36}" rx="${D(1)}" fill="rgba(0,0,0,${a})"/>`;
    s+=`<rect x="${pl.x+pl.w*0.53}" y="${pl.y+pl.h*0.32}" width="${pl.w*0.1}" height="${pl.h*0.36}" rx="${D(1)}" fill="rgba(0,0,0,${a})"/>`;
  } else {
    s+=`<path d="M ${pl.x+pl.w*0.4} ${pl.y+pl.h*0.3} L ${pl.x+pl.w*0.7} ${pl.y+pl.h*0.5} L ${pl.x+pl.w*0.4} ${pl.y+pl.h*0.7} Z" fill="rgba(0,0,0,${a})"/>`;
  }
  return s;
}
function pageClip(a){
  const c=G.content; let s='';
  if(!S.clip.length){
    const cx=c.x+c.w/2;
    s+=tabIcon(2,lx(cx),ly(c.y+34),0.30*a).replace(/stroke-width="[^"]+"/g,`stroke-width="${D(2.2)}"`);
    s+=T('Nothing copied yet',cx,c.y+72,14,SEMI,WHITE,0.85*a,'middle');
    s+=T('Text, links, colours, files and images show up here',cx,c.y+90,11.5,REG,WHITE,0.45*a,'middle');
    return s;
  }
  s+=searchBox('Search',S.clipQ,S.edit&&S.edit.k==='clipq',a);
  const f=clipFiltered();
  if(!f.length){ s+=T('No matches',c.x+c.w/2,c.y+28+30,13,SEMI,WHITE,0.6*a,'middle'); return s; }
  const ly0=c.y+28; let inner='';
  const first=Math.floor(S.clipScroll), last=Math.min(first+4,f.length);
  for(let p=first;p<last;p++){
    const abs=f[p], e=S.clip[abs], y=ly0+(p-S.clipScroll)*SROW_H;
    const row={x:c.x,y:y+2,w:c.w,h:SROW_H-4};
    const hov=S.hover&&S.hover.t==='crow'&&S.hover.p===p;
    if(hov) inner+=RR(row,9,rgba(WHITE,0.08*a));
    const fl=flashV('clip',abs); if(fl>0) inner+=RR(row,9,rgba(ACCENT,0.28*fl*a));
    if(e.pinned) inner+=CI(row.x+6,row.y+row.h/2,2.3,rgba(ACCENT,a));
    const icx=lx(row.x+12+15), icy=ly(row.y+row.h/2);
    inner+=kindIconE(e,icx,icy,a);
    const tx=row.x+12+30+8, avail=row.w-(tx-row.x)-64, ty=row.y+16.5;
    if(e.kind==='link'){
      const host=tfit(e.host,12.5,SEMI,avail); const hw=measureText(host,12.5,SEMI);
      inner+=T(host,tx,ty,12.5,SEMI,WHITE,0.92*a);
      if(D(avail)-hw>D(12) && e.rest){ inner+=text(lx(tx)+hw,ly(ty),tfit(e.rest,12.5,REG,avail-hw/3),12.5,REG,WHITE,0.45*a); }
    } else if(e.kind==='color'){
      const hw=measureText(e.text,12.5,SEMI);
      inner+=T(e.text,tx,ty,12.5,SEMI,WHITE,0.92*a); inner+=text(lx(tx)+hw+D(10),ly(ty),e.rgb,11.5,REG,WHITE,0.45*a);
    } else inner+=T(tfit(e.text,12.5,REG,avail),tx,ty,12.5,REG,WHITE,0.88*a);
    const lab = fl>0.05 ? ['Copied',ACCENT,Math.min(fl,1)*a] : hov ? ['Copy',WHITE,0.5*a] : null;
    if(lab) inner+=T(lab[0],row.x+row.w-10,row.y+16,10.5,SEMI,lab[1],lab[2],'end');
  }
  s+=clipped({x:c.x-8,y:ly0,w:c.w+16,h:c.h-28},inner);
  s+=scrollThumb({x:c.x,y:ly0,w:c.w,h:c.h-28},f.length,3,S.clipScroll,a)||'';
  return s;
}
function kindIconE(e,cx,cy,a){
  if(e.kind==='color'){
    const col=e.col||[255,138,101];
    return `<path d="${rrectPath(cx-D(10.8),cy-D(10.8),D(21.6),D(21.6),D(6.5))}" fill="${rgba(WHITE,0.20*a)}"/><path d="${rrectPath(cx-D(10),cy-D(10),D(20),D(20),D(6))}" fill="${rgba(e.text==='#7AA8FF'?[122,168,255]:col,a)}"/>`;
  }
  return kindIcon(e.kind,cx,cy,a);
}
function pageTimer(a){
  let s=''; const t=S.timer, secs=timerSecs();
  const ring_=G.t_ring, cx=ring_.x+ring_.w/2, cy=ring_.y+ring_.h/2;
  const frac = t.mode===0 ? clamp(secs/t.total,0,1) : (secs%60)/60;
  s+=`<circle cx="${lx(cx)}" cy="${ly(cy)}" r="${D(40)}" stroke="${rgba(WHITE,0.35*a)}" stroke-width="${D(7)}" fill="none"/>`;
  s+=arc(lx(cx),ly(cy),D(40),frac,ACCENT,a,D(7));
  s+=T(fmtClock(secs),cx,cy+7,21,SEMI,WHITE,a,'middle');
  const state = t.mode===0 ? (t.running?'Running':secs<=0?'Time is up':secs>=t.total-0.5?'Ready':'Paused') : (t.running?'Running':'Stopwatch');
  s+=T(state,cx,cy+26,10.5,REG,WHITE,0.5*a,'middle');
  const hv=S.hover&&S.hover.t, hi=S.hover&&S.hover.i;
  if(t.mode===0){
    const presets=[1,5,10,25,45];
    G.t_presets.forEach((r,i)=>{
      const sel=presets[i]*60===t.total;
      s+=RR(r,13,sel?rgba(ACCENT,0.25*a):rgba(WHITE,(hv==='preset'&&hi===i?0.16:0.08)*a));
      s+=T(presets[i]+'m',r.x+r.w/2,r.y+17.5,12,SEMI,WHITE,(sel?1:0.75)*a,'middle');
    });
  } else s+=T('Stopwatch',G.t_presets[0].x,G.t_presets[0].y+18,12,SEMI,WHITE,0.4*a);
  const btn=(r,label,primary,hot)=>{
    s+=RR(r,r.h/2,primary?rgba(WHITE,(hot?1:0.92)*a):rgba(WHITE,(hot?0.17:0.09)*a));
    s+=T(label,r.x+r.w/2,r.y+r.h/2+4.5,primary?12.5:12,SEMI,primary?[0,0,0]:WHITE,primary?a:0.9*a,'middle');
  };
  if(t.mode===0) btn(G.t_minus,'-1m',false,hv==='tminus');
  btn(G.t_toggle,t.running?'Pause':(t.mode===0&&secs<=0?'Restart':'Start'),true,hv==='ttoggle');
  if(t.mode===0) btn(G.t_plus,'+1m',false,hv==='tplus');
  btn(G.t_reset,'Reset',false,hv==='treset');
  s+=T(t.mode===0?'Scroll to change the time':'Click “Timer” (top left) to switch mode',G.t_presets[0].x,G.content.y+104,10.5,REG,WHITE,0.32*a);
  return s;
}
function pageTasks(a){
  const c=G.content; let s='';
  const foc=S.edit&&S.edit.k==='task';
  s+=searchBox('Add a task  ·  due 17:00 or due tomorrow',S.taskInput,foc,a,'+');
  if(!S.tasks.length){
    const cx=c.x+c.w/2, cy=c.y+28+28;
    s+=T('Nothing to do',cx,cy,13,SEMI,WHITE,0.7*a,'middle'); s+=T('Type above, or use > task in the launcher',cx,cy+18,11,REG,WHITE,0.4*a,'middle'); return s;
  }
  let inner=''; const ly0=c.y+28;
  const first=Math.floor(S.taskScroll), last=Math.min(first+4,S.tasks.length);
  for(let p=first;p<last;p++){
    const t=S.tasks[p], y=ly0+(p-S.taskScroll)*SROW_H, row={x:c.x,y:y+2,w:c.w,h:SROW_H-4};
    const hv=S.hover&&(S.hover.t==='trow'||S.hover.t==='tx')&&S.hover.p===p;
    if(hv) inner+=RR(row,9,rgba(WHITE,0.08*a));
    const bx=row.x+20, by=row.y+row.h/2;
    if(t.done){
      inner+=CI(bx,by,7.5,rgba(ACCENT,0.95*a));
      inner+=`<path d="M ${lx(bx)-D(3)} ${ly(by)} L ${lx(bx)-D(0.8)} ${ly(by)+D(2.2)} L ${lx(bx)+D(3.2)} ${ly(by)-D(2.4)}" stroke="${rgba([0,0,0],0.9*a)}" stroke-width="${D(1.5)}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
    } else inner+=`<circle cx="${lx(bx)}" cy="${ly(by)}" r="${D(7)}" stroke="${rgba(WHITE,(hv?0.7:0.4)*a)}" stroke-width="${D(1.5)}" fill="none"/>`;
    const right=row.x+row.w-26-2; let chipW=0;
    if(t.due && !t.done){
      const col=t.state==='soon'?TASK_ORANGE:WHITE, al=t.state==='later'?0.5:0.95;
      chipW=measureText(t.due,10.5,SEMI)/SCALE; inner+=T(t.due,right,row.y+16,10.5,SEMI,col,al*a,'end');
    }
    const tx=row.x+38, avail=right-tx-chipW-10, str=tfit(t.text,12.5,REG,avail);
    inner+=T(str,tx,row.y+16.5,12.5,REG,WHITE,(t.done?0.38:0.9)*a);
    if(t.done){ const w=measureText(str,12.5,REG)/SCALE; inner+=RR({x:tx,y:row.y+12,w,h:1.2},0.6,rgba(WHITE,0.38*a)); }
    if(hv) inner+=T('×',row.x+row.w-13,row.y+row.h/2+5,15,REG,WHITE,(S.hover.t==='tx'?0.9:0.4)*a,'middle');
  }
  s+=clipped({x:c.x-8,y:ly0,w:c.w+16,h:c.h-28},inner);
  s+=scrollThumb({x:c.x,y:ly0,w:c.w,h:c.h-28},S.tasks.length,3,S.taskScroll,a)||'';
  return s;
}
function pageAgenda(a){
  if(S.agendaView==='month') return pageMonth(a);
  let s=''; const c=G.content; const card=AGENDA_CARD;
  const cardL={x:card.x,y:card.y,w:card.w,h:card.h};
  const listW=card.x-c.x-12; const rows=agendaList();
  const dayW=62,timeW=CFG.clock24h?44:62;
  rows.forEach((row,i)=>{
    const base=c.y+17+i*22;
    if(i>0&&row.day==='') s+=RR({x:c.x,y:base-18,w:listW,h:1},0,rgba(WHITE,0.06*a));
    s+=T(row.day,c.x,base,11,SEMI,WHITE,0.8*a);
    s+=T(row.time,c.x+dayW-(CFG.clock24h?0:0),base,11,REG,row.running?ACCENT:WHITE,(row.running?0.95:0.5)*a);
    s+=T(tfit(row.title,12.5,REG,listW-dayW-timeW-8),c.x+dayW+timeW+8-8,base,12.5,REG,WHITE,0.9*a);
  });
  if(!rows.length) s+=T('No events in the next '+CFG.agendaDays+' days',c.x,c.y+30,12,REG,WHITE,0.5*a);
  s+=RR(cardL,14,rgba(WHITE,0.07*a));
  const sx=card.x+30, sy=card.y+30;
  s+=CI(sx,sy,8,rgba([255,204,90],0.95*a));
  for(let k=0;k<8;k++){ const ang=k*Math.PI/4;
    s+=`<line x1="${lx(sx)+D(11)*Math.cos(ang)}" y1="${ly(sy)+D(11)*Math.sin(ang)}" x2="${lx(sx)+D(14)*Math.cos(ang)}" y2="${ly(sy)+D(14)*Math.sin(ang)}" stroke="${rgba([255,204,90],0.8*a)}" stroke-width="${D(1.6)}" stroke-linecap="round"/>`; }
  s+=T(temp(9),card.x+62,card.y+41,30,SEMI,WHITE,0.95*a);
  s+=T('Clear',card.x+14,card.y+68,12,SEMI,WHITE,0.8*a);
  s+=T(`H ${temp(11)}  L ${temp(4)}`,card.x+14,card.y+85,11,REG,WHITE,0.55*a);
  s+=T('Wind 9 km/h',card.x+14,card.y+101,11,REG,WHITE,0.4*a);
  return s;
}
function pageMonth(a){
  const c=G.content, g=monthGeo(); let s='';
  const mn=['January','February','March','April','May','June','July','August','September','October','November','December'];
  s+=T(mn[S.agendaMonth]+' '+S.agendaYear,c.x+2,c.y+12,12.5,SEMI,WHITE,0.92*a);
  [[g.prev,'‹','mprev'],[g.next,'›','mnext']].forEach(([r,l,id])=>{
    s+=RR(r,8,rgba(WHITE,((S.hover&&S.hover.t===id)?0.18:0.07)*a)); s+=T(l,r.x+r.w/2,r.y+r.h/2+4,12,SEMI,WHITE,0.75*a,'middle'); });
  const letters=CFG.weekStart?['S','M','T','W','T','F','S']:['M','T','W','T','F','S','S'];
  letters.forEach((d,i)=>{ s+=T(d,c.x+(i+0.5)*g.cw,c.y+24,8,SEMI,WHITE,0.32*a,'middle'); });
  g.cells.forEach((d,i)=>{
    if(!d) return; const r=g.cellR(i);
    const hov=S.hover&&S.hover.t==='mday'&&S.hover.i===i, picked=d.day===S.agendaSel;
    if(hov||picked||d.today) s+=RR(infl(r,-1.5),6,rgba(ACCENT,(hov?0.26:d.today?0.18:0.10)*a));
    const col=(d.today||picked)?ACCENT:WHITE, al=(d.today||picked)?0.95:(d.events?0.95:0.62);
    s+=T(String(d.day),r.x+r.w/2,r.y+r.h/2+3.5,10,SEMI,col,al*a,'middle');
    if(d.events) s+=CI(r.x+r.w-5,r.y+r.h/2,1.5,rgba(ACCENT,0.9*a));
  });
  const p=g.panel; s+=RR(p,12,rgba(WHITE,0.06*a));
  const cell=g.cells.find(d=>d&&d.day===S.agendaSel);
  const dt=new Date(S.agendaYear,S.agendaMonth,S.agendaSel);
  s+=T(['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][dt.getDay()]+' '+S.agendaSel+' '+mn[S.agendaMonth].slice(0,3),p.x+10,p.y+16,9.5,SEMI,ACCENT,0.9*a);
  const ev=cell?(EVENTS[cell.off]||[]):[];
  if(!ev.length) s+=T('No events',p.x+10,p.y+36,9.5,REG,WHITE,0.35*a);
  ev.slice(0,4).forEach((e,i)=>{ s+=T(fmtTod(e[0]),p.x+10,p.y+36+i*20,9.5,SEMI,WHITE,0.6*a); s+=T(tfit(e[1],10.5,REG,p.w-24),p.x+10,p.y+48+i*20,10.5,REG,WHITE,0.9*a); });
  return s;
}
function pageShelfLive(a){
  const hv=S.hover&&S.hover.t;
  let s=pageShelf(a,{ask:{active:S.ask.active,from:S.ask.from,files:S.ask.files,mb:S.ask.mb,acceptHot:hv==='accept'},dragOver:S.dragOver,tiles:S.shelf});
  // hover + send progress on the Nearby devices
  DEVICES.forEach((d,i)=>{
    const r={x:SHELF_RAIL.x,y:SHELF_RAIL.y+16+i*34,w:SHELF_RAIL.w,h:30};
    if(hv==='dev'&&S.hover.i===i) s+=RR(r,9,rgba(ACCENT,0.14*a));
    if(S.send&&S.send.dev===d){
      const p=clamp((S.now-S.send.t0)/1.6,0,1);
      s+=RR({x:r.x+8,y:r.y+r.h-4,w:(r.w-16),h:2},1,rgba(WHITE,0.15*a));
      s+=RR({x:r.x+8,y:r.y+r.h-4,w:(r.w-16)*p,h:2},1,rgba(ACCENT,a));
    }
  });
  if(hv==='tile'){ const i=S.hover.i; s+=T('×',SHELF_LEFT.x+i*82+66,SHELF_LEFT.y+14,15,REG,WHITE,0.8*a,'middle'); }
  return s;
}
function pageSettingsLive(a){
  const c=G.content; let s='';
  const hv=S.hover;
  if(S.scat===null){
    CATS.forEach((cat,i)=>{
      const r=cardRect(i), hov=hv&&hv.t==='cat'&&hv.i===i;
      s+=RR(r,14,rgba(WHITE,(hov?0.13:0.07)*a));
      const tile={x:r.x+8,y:r.y+r.h/2-14,w:28,h:28};
      s+=RR(tile,9,rgba(ACCENT,(hov?0.28:0.16)*a));
      s+=catIcon(cat.name,lx(tile.x+14),ly(tile.y+14),a);
      s+=T(cat.title,r.x+44,r.y+22,11.5,SEMI,WHITE,0.95*a);
      s+=T(tfit(catSummary(i),10,REG,r.w-50),r.x+44,r.y+37,10,REG,WHITE,0.5*a);
    });
    return s;
  }
  const ids=catRows(S.scat);
  if(CATS[S.scat].grid){
    ids.forEach((id,i)=>{
      const r=gridRect(i), on=CFG[id], hov=hv&&hv.t==='sgrid'&&hv.i===i;
      s+=RR(r,9,on?rgba(ACCENT,(hov?0.30:0.20)*a):rgba(WHITE,(hov?0.12:0.07)*a));
      s+=T(ROWDEFS[id].grid||ROWDEFS[id].label,r.x+9,r.y+r.h/2+4,11.5,REG,WHITE,(on?1:0.6)*a);
      const dx=r.x+r.w-14,dy=r.y+r.h/2;
      if(on){ s+=CI(dx,dy,6,rgba(ACCENT,0.22*a)); s+=CI(dx,dy,3.5,rgba(ACCENT,a)); } else s+=CI(dx,dy,3.5,rgba(WHITE,0.22*a));
    });
    return s;
  }
  let inner='';
  const first=Math.floor(S.sscroll), last=Math.min(first+SVIS+1,ids.length);
  for(let i=first;i<last;i++){
    const id=ids[i], def=ROWDEFS[id], y=c.y+(i-S.sscroll)*SROW_H;
    const hovRow=hv&&(hv.t==='srow'||hv.t==='srowbg')&&hv.idx===i;
    if(hovRow&&def.ctl==='toggle') inner+=RR({x:c.x,y:y+2,w:c.w,h:SROW_H-4},9,rgba(WHITE,0.06*a));
    inner+=T(def.label,c.x+8,y+18.5,12.5,REG,WHITE,0.88*a);
    const sr=subRects(def,SET_RIGHT,y), hsub=k=>hv&&hv.t==='srow'&&hv.idx===i&&hv.k===k&&!hv.rowOnly;
    switch(def.ctl){
      case 'toggle': { const on=CFG[id], r=sr[0], tr={x:r.x+1,y:r.y+1,w:34,h:18};
        inner+=RR(tr,9,on?rgba(ACCENT,a):rgba(WHITE,(hovRow?0.24:0.16)*a)); inner+=CI(on?tr.x+tr.w-9:tr.x+9,tr.y+9,7,rgba(WHITE,a)); break; }
      case 'seg': { const whole={x:sr[0].x,y:sr[0].y,w:sr[sr.length-1].x+sr[sr.length-1].w-sr[0].x,h:sr[0].h};
        inner+=RR(whole,10,rgba(WHITE,0.08*a));
        sr.forEach((r,k)=>{ const sel=CFG[id]===k; if(sel) inner+=RR(infl(r,-2),8,rgba(WHITE,0.20*a));
          inner+=T(def.opts[k],r.x+r.w/2,r.y+14.5,11.5,SEMI,WHITE,(sel?1:hsub(k)?0.85:0.5)*a,'middle'); }); break; }
      case 'chips': { const whole={x:sr[0].x,y:sr[0].y,w:sr[sr.length-1].x+sr[sr.length-1].w-sr[0].x,h:sr[0].h};
        inner+=RR(whole,10,rgba(WHITE,0.08*a));
        sr.forEach((r,k)=>{ const on=CFG[id][k]; if(on) inner+=RR(infl(r,-2),8,rgba(ACCENT,0.85*a)); else if(hsub(k)) inner+=RR(infl(r,-2),8,rgba(WHITE,0.10*a));
          inner+=T(def.opts[k],r.x+r.w/2,r.y+14.5,11,SEMI,WHITE,(on?1:hsub(k)?0.85:0.5)*a,'middle'); }); break; }
      case 'swatch': sr.forEach((r,k)=>{ const cx=r.x+r.w/2, cy=r.y+r.h/2;
          if(k===0){ inner+=`<circle cx="${lx(cx)}" cy="${ly(cy)}" r="${D(5.5)}" stroke="${rgba(WHITE,0.6*a)}" stroke-width="${D(1.4)}" fill="none"/>`; inner+=T('A',cx,cy+3.2,8.5,SEMI,WHITE,0.7*a,'middle'); }
          else inner+=CI(cx,cy,hsub(k)?7.2:6.5,rgba(ACCENTS[k-1],a));
          if(CFG.accent===k) inner+=`<circle cx="${lx(cx)}" cy="${ly(cy)}" r="${D(9)}" stroke="${rgba(WHITE,0.9*a)}" stroke-width="${D(1.5)}" fill="none"/>`; }); break;
      case 'step': sr.forEach((r,k)=>{ inner+=RR(r,10,rgba(WHITE,(hsub(k)?0.20:0.10)*a)); inner+=RR({x:r.x+r.w/2-4,y:r.y+r.h/2-0.8,w:8,h:1.6},0.8,rgba(WHITE,a));
          if(k===1) inner+=RR({x:r.x+r.w/2-0.8,y:r.y+r.h/2-4,w:1.6,h:8},0.8,rgba(WHITE,a)); });
        inner+=T(def.fmt(CFG[id]),(sr[0].x+sr[0].w+sr[1].x)/2,sr[0].y+14.5,12,SEMI,WHITE,a,'middle'); break;
      case 'buttons': sr.forEach((r,k)=>{ inner+=RR(r,10,rgba(WHITE,(hsub(k)?0.20:0.10)*a)); inner+=T(def.opts[k],r.x+r.w/2,r.y+14.5,11.5,SEMI,WHITE,0.9*a,'middle'); }); break;
      case 'text': { const r=sr[0], ed=S.edit&&S.edit.k==='set'&&S.edit.id===id;
        inner+=RR(r,9,ed?rgba(ACCENT,0.16*a):rgba(WHITE,(hovRow?0.12:0.07)*a));
        const v=CFG[id], empty=!v, shown=tfit(empty?def.hint:v,10.5,REG,r.w-12);
        inner+=T(shown,r.x+6,r.y+14,10.5,REG,ed?ACCENT:WHITE,(empty?0.38:0.9)*a);
        if(ed&&caretOn()) inner+=`<rect x="${lx(r.x+6)+measureText(empty?'':shown,10.5,REG)+D(1.5)}" y="${ly(r.y+4)}" width="${D(1.2)}" height="${D(12)}" fill="${rgba(ACCENT,a)}"/>`; break; }
    }
  }
  s+=clipped({x:c.x-8,y:c.y,w:c.w+16,h:c.h},inner);
  return s;
}
// ===================================== launcher drawing ===========================================
function lauBadge(sec,title,b,a){
  const cx=b.x+9, cy=b.y+9; let s='';
  switch(sec){
    case 'calc': s+=RR(b,5,rgba(ACCENT,0.34*a)); s+=T('=',cx,cy+4.5,13,SEMI,WHITE,0.95*a,'middle'); break;
    case 'try': s+=RR(b,5,rgba(ACCENT,0.34*a)); s+=T('/',cx,cy+4,12,SEMI,WHITE,0.95*a,'middle'); break;
    case 'apps': s+=RR(b,5,rgba(ACCENT,0.34*a)); s+=T((title[0]||'').toUpperCase(),cx,cy+4,11,SEMI,WHITE,0.95*a,'middle'); break;
    case 'files': { const pg={x:b.x+3,y:b.y+1,w:12,h:16}; s+=RR(pg,2.5,rgba(WHITE,0.24*a)); for(let k=0;k<3;k++) s+=RR({x:pg.x+2.5,y:pg.y+6+k*3,w:7,h:1.2},0.6,rgba(WHITE,0.55*a)); break; }
    case 'web': s+=CI(cx,cy,8.5,rgba(WHITE,0.14*a)); s+=T('G',cx,cy+4,11,SEMI,WHITE,0.9*a,'middle'); break;
    case 'cmd': s+=RR(b,5,rgba(WHITE,0.16*a)); s+=T('>',cx,cy+4,12,SEMI,ACCENT,0.95*a,'middle'); break;
    case 'send': s+=RR(b,5,rgba(ACCENT,0.34*a)); s+=`<path d="M ${lx(cx)-D(5.5)} ${ly(cy)+D(4.5)} L ${lx(cx)+D(6)} ${ly(cy)-D(5)} L ${lx(cx)+D(1.5)} ${ly(cy)+D(5)} L ${lx(cx)-D(0.3)} ${ly(cy)+D(1.4)} Z" fill="${rgba(WHITE,0.92*a)}"/>`; break;
  }
  return s;
}
function drawLauncher(a){
  const L=S.lau, f=LAU_SEARCH, cy=f.y+f.h/2; let s='';
  s+=RR(f,10,rgba(WHITE,0.10*a)); s+=RS(infl(f,0.5),10.5,rgba(ACCENT,0.55*a),1);
  s+=magnifier(f.x+14,cy,a);
  const tx=f.x+26; let caretX=lx(tx);
  if(!L.q) s+=T('Search apps, files, the web  ·  > commands  ·  : emoji',tx,cy+4,12,REG,WHITE,0.38*a);
  else { const shown=tfit(L.q,13,REG,f.w-72); s+=T(shown,tx,cy+4.5,13,REG,WHITE,0.95*a); caretX+=measureText(shown,13,REG)+D(1.5); }
  if(caretOn()) s+=`<rect x="${caretX}" y="${ly(cy-7.5)}" width="${D(1.3)}" height="${D(15)}" rx="${D(0.6)}" fill="${rgba(WHITE,0.85*a)}"/>`;
  s+=T('Esc',f.x+f.w-20,cy+3.5,9.5,SEMI,WHITE,0.35*a,'middle');
  if(!L.items.length){
    const msg=L.q.trim()[0]==='>'?'No matching command':L.q.trim()[0]===':'?'No matching emoji':'Type to search  ·  > commands  ·  : emoji';
    s+=T(msg,PANEL_W/2,HEADER_H+17,11.5,REG,WHITE,0.42*a,'middle'); return s;
  }
  for(let vi=0;vi<MAXLINES;vi++){
    const l=L.lines[L.scroll+vi]; if(!l) break; const r=lauLineRect(vi);
    if(l.t==='h') s+=T(l.title.toUpperCase(),r.x+12,r.y+17,9.5,SEMI,WHITE,0.38*a);
    else if(l.t==='i'){
      const it=L.items[l.i], sel=l.i===L.sel;
      if(sel) s+=RR(r,9,rgba(ACCENT,0.26*a));
      s+=lauBadge(it.sec,it.title,{x:r.x+10,y:r.y+r.h/2-9,w:18,h:18},a);
      const tx2=r.x+38, verb=sel?it.verb:'', vw=verb?measureText(verb,10.5,SEMI)/SCALE+10:0, avail=r.x+r.w-tx2-12-vw, ty=r.y+16.5;
      const title=tfit(it.title,12.5,REG,avail), tw=measureText(title,12.5,REG)/SCALE;
      s+=T(title,tx2,ty,12.5,REG,WHITE,0.92*a);
      if(it.detail&&avail-tw>40) s+=T(tfit(it.detail,11,REG,avail-tw-10),tx2+tw+10,ty,11,REG,WHITE,0.40*a);
      if(verb) s+=T(verb,r.x+r.w-10,r.y+16,10.5,SEMI,WHITE,0.6*a,'end');
    }
    else if(l.t==='e'){
      for(let col=0;col<6;col++){ const i=l.first+col, it=L.items[i]; if(!it||it.sec!=='emoji') break;
        const tr=lauEmojiRect(vi,col), on=i===L.sel;
        s+=RR(tr,10,on?rgba(ACCENT,0.30*a):rgba(WHITE,0.07*a)); if(on) s+=RS(infl(tr,0.5),10.5,rgba(ACCENT,0.8*a),1);
        s+=T(it.title,tr.x+tr.w/2,tr.y+tr.h/2+8,24,REG,WHITE,0.95*a,'middle'); }
    }
    else if(l.t==='hint'){
      const sel=L.items[L.sel];
      const msg = sel&&sel.sec==='emoji' ? `${sel.detail}  ·  Enter paste  ·  Ctrl+C copy` : sel&&sel.sec==='try' ? '↑ ↓ choose  ·  Enter try it  ·  Esc close' : '↑ ↓ choose  ·  Enter run  ·  Esc close';
      s+=T(msg,r.x+12,r.y+17,10,REG,WHITE,0.38*a);
    }
  }
  const total=L.lines.length;
  if(total>MAXLINES){ const top=HEADER_H, h=MAXLINES*LINE_H, th=Math.max(16,h*MAXLINES/total), ty=top+(h-th)*clamp(L.scroll/(total-MAXLINES),0,1);
    s+=RR({x:PANEL_W-8,y:ty,w:3,h:th},1.5,rgba(WHITE,0.22*a)); }
  return s;
}

// ===================================== frame =====================================================
function applyTargets(){
  let w,h,wantPeek=false;
  if(S.lauOpen){ w=PANEL_W; h=lauHeight(); }
  else if(S.expanded){ w=EXPANDED.w; h=EXPANDED.h; }
  else if(S.peek){ w=PEEK.w; h=PEEK.h; wantPeek=true; }
  else { w=COLLAPSED.w; h=COLLAPSED.h; }
  S.sw.setTarget(w); S.sh.setTarget(h); S.peekS.setTarget(wantPeek?1:0);
}
function RRd(x,y,w,h,r,fill){ return `<path d="${rrectPath(x,y,w,h,r)}" fill="${fill}"/>`; }
function frame(){
  _cid=0;
  const w=S.sw.pos, h=S.sh.pos, k=CFG.uiScale/100, mg=CFG.style?8:0, isl=CFG.style===1;
  const silW=D(w), silH=D(h), silX=FCX-silW/2;
  S.lauVis = S.lauOpen || (S.lauVis && h>COLLAPSED.h+6 && h>S.sh.target+4);
  let tOpen, expA;
  if(S.lauVis){ const den=Math.max(1,(S.lauOpen?S.sh.target:lauHeight())-COLLAPSED.h); tOpen=clamp01((h-COLLAPSED.h)/den); expA=smoothstep(0.45,0.9,tOpen); }
  else { tOpen=clamp01((h-COLLAPSED.h)/(EXPANDED.h-COLLAPSED.h)); expA=smoothstep(0.50,0.92,tOpen); }
  const compactA=1-smoothstep(0.12,0.40,tOpen);
  const rBot=isl?Math.min(silH/2,D(26)):Math.min(silH*0.5,D(30)), ear=isl?0:lerp(8,12,tOpen)*SCALE;
  const shape = isl ? rrectPath(silX,0,silW,silH,rBot) : notchPath(silX,0,silW,silH,rBot,ear);
  const tr=TRACKS[S.media.i];
  let svg=`<defs><linearGradient id="art1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tr.c[0]}"/><stop offset="1" stop-color="${tr.c[1]}"/></linearGradient>
    <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter></defs>`;
  svg+=`<g transform="translate(${FCX} 0) scale(${k}) translate(${-FCX} ${D(mg)})">`;
  svg+=`<ellipse cx="${FCX}" cy="${silH*0.55}" rx="${silW*0.56}" ry="${silH*0.62+18}" fill="rgba(0,0,0,0.38)" filter="url(#blur)"/>`;
  svg+=`<clipPath id="pillclip"><path d="${shape}"/></clipPath><path d="${shape}" fill="#000"/><g clip-path="url(#pillclip)">`;
  const sil={x:silX,y:0,w:silW,h:silH};
  if(compactA>0.01 && !S.lauVis){
    if(S.peek && !S.expanded){ if(S.peekS.pos>0.01) svg+=drawPeek(sil,compactA*S.peekS.pos,S.peek.info); }
    else {
      const cy=silH/2; let s2='';
      if(CFG.albumArt) s2+=`<path d="${rrectPath(silX+D(11),cy-D(10),D(20),D(20),D(6))}" fill="url(#art1)" opacity="${compactA}"/>`;
      // right cluster, right to left: equalizer | shelf count | timer. Art stays on the left.
      const tm=S.timer, tOn=tm.running||(tm.mode===0&&tm.left<tm.total&&tm.left>0)||(tm.mode===1&&tm.swAcc>0);
      const left=silX+D(44), rightEdge=silX+silW-D(14);
      let rx=rightEdge;
      if(CFG.equalizer){ s2+=drawEqAbs(rightEdge,cy,S.media.playing,S.now,ACCENT,compactA); rx=rightEdge-D(36); }
      const nShelf=S.shelf.length;
      if(nShelf){
        const n=String(nShelf), tw=measureText(n,11,SEMI), need=tw+D(26);
        if(rx-need>=left){
          s2+=text(rx,cy+D(4),n,11,SEMI,WHITE,0.9*compactA,'end');
          const fx=rx-tw-D(5)-D(15);
          s2+=RRd(fx,cy-D(6),D(15),D(11),D(2.5),rgba([232,173,77],compactA))+RRd(fx,cy-D(8),D(6),D(3),D(1.2),rgba([232,173,77],compactA));
          rx=fx-D(10);
        }
      }
      if(tOn){
        const secs=timerSecs(), frac=tm.mode===0?clamp(secs/tm.total,0,1):(secs%60)/60, tcol=tm.running?ACCENT:WHITE;
        const tStr=fmtClock(secs), tw=measureText(tStr,11.5,SEMI), need=tw+D(22);
        if(rx-need>=left){
          s2+=text(rx,cy+D(4.2),tStr,11.5,SEMI,tcol,compactA*(tm.running?1:0.7),'end');
          const ringX=rx-tw-D(11);
          s2+=`<circle cx="${ringX}" cy="${cy}" r="${D(5.5)}" stroke="${rgba(WHITE,0.25*compactA)}" stroke-width="${D(2)}" fill="none"/>`+arc(ringX,cy,D(5.5),frac,tcol,compactA,D(2));
        }
      }
      svg+=s2;
    }
  }
  if(expA>0.01 && S.lauVis){ svg+=drawLauncher(expA); svg+=''; }
  else if(expA>0.01){
    const tabPos=clamp(S.tabS.pos,0,8), hv=S.hover;
    const step=D(G.tabs[1].x-G.tabs[0].x), hx=PX(G.tabs[0])+tabPos*step;
    svg+=`<path d="${rrectPath(hx,PY(G.tabs[0]),D(G.tabs[0].w),D(G.tabs[0].h),D(12))}" fill="${rgba(WHITE,0.13*expA)}"/>`;
    for(let i=0;i<TAB_COUNT;i++){
      const r=G.tabs[i], ccx=PX(r)+D(r.w)/2, ccy=PY(r)+D(r.h)/2, act=1-Math.min(Math.abs(tabPos-i),1);
      const hov=hv&&hv.t==='tab'&&hv.i===i?1:0;
      svg+=tabIcon(i,ccx,ccy,Math.min(0.45+0.55*act+0.25*hov*(1-act),1)*expA);
    }
    // pin
    { const hovp=hv&&hv.t==='pin', cx=G.pin.x+G.pin.w/2, cy=G.pin.y+G.pin.h/2;
      if(hovp) svg+=CI(cx,cy,12,rgba(WHITE,0.10*expA));
      const col=S.pinned?ACCENT:WHITE, al=S.pinned?1:hovp?0.85:0.5;
      svg+=CI(cx,cy-2.5,3.6,rgba(col,al*expA)); svg+=RR({x:cx-0.8,y:cy+0.5,w:1.6,h:7},0.8,rgba(col,al*expA)); }
    const vis=i=>1-Math.min(Math.abs(tabPos-i),1), hc=hv&&hv.t==='clear'?0.9:null;
    const cl=G.clear, clY=cl.y+16;
    if(vis(2)>0.01&&S.clip.length) svg+=T('Clear',cl.x+2,clY,11.5,SEMI,WHITE,(hc||0.5)*vis(2)*expA);
    if(vis(4)>0.01) svg+=T(S.timer.mode?'Stopwatch':'Timer',cl.x+2,clY,10.5,SEMI,ACCENT,(hc?0.9:0.55)*vis(4)*expA);
    if(vis(5)>0.01&&S.tasks.some(t=>t.done)) svg+=T('Clear',cl.x+2,clY,11.5,SEMI,WHITE,(hc||0.5)*vis(5)*expA);
    if(vis(7)>0.01&&S.shelf.length) svg+=T('Clear',cl.x+2,clY,11.5,SEMI,WHITE,(hc||0.5)*vis(7)*expA);
    if(vis(6)>0.01){ svg+=RR(cl,12,rgba(WHITE,(hc?0.20:0.10)*vis(6)*expA)); svg+=T(S.agendaView==='month'?'‹ List':'Month',cl.x+cl.w/2,clY,11,SEMI,WHITE,0.85*vis(6)*expA,'middle'); }
    if(vis(8)>0.01){
      if(S.scat!==null){ svg+=RR(cl,12,rgba(WHITE,(hc?0.20:0.10)*vis(8)*expA)); if(S.saved>0.01) svg+=RR(cl,12,rgba(ACCENT,0.30*S.saved*vis(8)*expA)); svg+=T('‹ Back',cl.x+cl.w/2,clY,11.5,SEMI,WHITE,0.9*vis(8)*expA,'middle'); }
      else if(S.saved>0.01) svg+=T('Saved',cl.x+2,clY,11.5,SEMI,ACCENT,S.saved*vis(8)*expA);
    }
    for(let i=0;i<=8;i++){
      const dd=i-tabPos; if(Math.abs(dd)>=1) continue;
      const pa=expA*(1-Math.abs(dd)); let pg='';
      if(i===0) pg=pageHome(pa); else if(i===1) pg=pageMedia(pa); else if(i===2) pg=pageClip(pa); else if(i===3) pg=pageSystem(pa,[S.gauge[0].pos,S.gauge[1].pos,S.gauge[2].pos]);
      else if(i===4) pg=pageTimer(pa); else if(i===5) pg=pageTasks(pa); else if(i===6) pg=pageAgenda(pa); else if(i===7) pg=pageShelfLive(pa); else pg=pageSettingsLive(pa);
      svg+=`<g transform="translate(${D(dd*40)} 0)">${pg}</g>`;
    }
  }
  svg+=`</g></g>`;
  return svg;
}

// ===================================== simulation step ============================================
function step(dt){
  S.now += dt;
  applyTargets();
  S.sw.step(dt); S.sh.step(dt); S.peekS.step(dt);
  S.tabS.setTarget(S.tab); S.tabS.step(dt);
  S.gauge.forEach(g=>g.step(dt));
  S.shelf.forEach(t=>t.pop.step(dt));
  if(S.now>S.gaugeAt){ S.gaugeAt=S.now+1.1;
    S.gauge[0].setTarget(clamp01(0.20+Math.random()*0.5)); S.gauge[1].setTarget(clamp01(0.25+Math.random()*0.5)); S.gauge[2].setTarget(clamp01(0.45+Math.random()*0.3)); }
  if(S.media.playing){ S.media.pos+=dt; if(S.media.pos>=TRACKS[S.media.i].dur){ S.media.i=(S.media.i+1)%3; S.media.pos=0; if(CFG.autoPeek) trackPeek(); } }
  const t=S.timer;
  if(t.mode===0 && t.running && S.now>=t.endAt){ t.running=false; t.left=0; peek('timer',{kind:'timer',tabIcon:4,line1:'Time is up',line2:'Timer finished',dur:3.5}, true); alarm(); }
  if(S.peek && S.now>S.peek.until) S.peek=null;
  if(S.expanded&&!S.pinned&&S.holdUntil&&S.now>S.holdUntil&&S.zone){ S.holdUntil=0; if(!S.zone(10)&&!S.ask.active&&!S.dragging&&!(S.edit&&S.edit.k!=='lau')) collapse(); }
  if(S.saved>0) S.saved=Math.max(0,S.saved-dt/1.1);
  if(S.send && S.now-S.send.t0>1.6){ const d=S.send.dev, lab=S.send.label; S.send=null; toast('Sent to '+d.name,lab,6); }
  S.hover = (S.ptr.in && !S.dragging) ? hitTest(S.ptr.lx,S.ptr.ly) : null;
  if(S.lauOpen && S.hover && S.hover.t==='litem' && S.ptr.moved){ S.lau.sel=S.hover.i; S.ptr.moved=false; }
}

// ===================================== mount / input ===============================================
const DESK = [
  {label:'Q3 Reports', size:'14 files', color:[232,173,77], icon:'folder'},
  {label:'invite.png', size:'340 KB', color:[122,168,255], icon:'file'},
  {label:'notes.txt', size:'2 KB', color:[200,204,214], icon:'file'},
];
function deskIconSvg(it){
  if(it.icon==='folder') return `<svg viewBox="0 0 64 52" width="100%"><rect x="6" y="2" width="26" height="14" rx="4" fill="#d99a3d"/><rect x="2" y="9" width="60" height="40" rx="6" fill="#e8ad4d"/><rect x="2" y="22" width="60" height="27" rx="6" fill="#f7c768"/></svg>`;
  const c=it.color; return `<svg viewBox="0 0 64 52" width="100%"><path d="M14 2h26l12 12v34a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3z" fill="rgba(${c[0]},${c[1]},${c[2]},.95)"/><path d="M40 2l12 12H43a3 3 0 0 1-3-3z" fill="rgba(0,0,0,.18)"/><text x="32" y="38" font-size="11" font-weight="700" text-anchor="middle" fill="rgba(0,0,0,.55)" font-family="Inter,system-ui,sans-serif">${it.label.split('.').pop().toUpperCase()}</text></svg>`;
}
function mount(root, opts){
  H = opts || {};
  root.classList.add('ni-root');
  root.innerHTML = `<svg class="ni-svg" viewBox="${VBX} 0 ${VBW} ${VBH}" preserveAspectRatio="xMidYMin meet" role="application" aria-label="Interactive Notch Island demo. Hover the notch at the top."></svg>
    <div class="ni-desk"></div><div class="ni-ghost" hidden></div>
    <input class="ni-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Notch Island text input" />`;
  const svg=root.querySelector('.ni-svg'), desk=root.querySelector('.ni-desk'), ghost=root.querySelector('.ni-ghost');
  INP=root.querySelector('.ni-input');
  INP.addEventListener('input',onInput); INP.addEventListener('keydown',onInputKey);
  INP.addEventListener('blur',()=>{ if(S.edit&&S.edit.k==='lau'&&S.lauOpen){ /* keep launcher open; refocus on next click */ } else if(S.edit&&S.edit.k!=='lau'){ S.edit=null; } });
  loadCfg();

  const toL=(cx,cy)=>{ const r=svg.getBoundingClientRect(); const sx=VBX+(cx-r.left)/r.width*VBW, sy=(cy-r.top)/r.height*VBH;
    const k=CFG.uiScale/100, mg=CFG.style?8:0; return {lx:EXPANDED.w/2+(sx-FCX)/(SCALE*k), ly:sy/(SCALE*k)-mg}; };
  const setPtr=(e,inside)=>{ const p=toL(e.clientX,e.clientY); const P=S.ptr; P.lx=p.lx; P.ly=p.ly; P.in=inside!==false; P.touch=e.pointerType==='touch'; P.moved=true; };
  const pillZone=(pad)=>{ const P=S.ptr; let W,Hh; if(S.lauOpen){W=PANEL_W;Hh=lauHeight();} else if(S.expanded){W=EXPANDED.w;Hh=EXPANDED.h;} else {W=S.sw.target;Hh=S.sh.target;}
    const l0=(EXPANDED.w-W)/2; return P.in && P.lx>=l0-pad && P.lx<=l0+W+pad && P.ly<=Hh+pad; };
  const clearT=()=>{ if(S.hoverT){clearTimeout(S.hoverT);S.hoverT=null;} };
  const clearL=()=>{ if(S.leaveT){clearTimeout(S.leaveT);S.leaveT=null;} };
  S.zone=pillZone;
  function pointerLogic(){
    if(S.dragging) return;
    const inside=pillZone(S.expanded?10:8);
    if(!S.expanded && !S.lauOpen){
      if(inside && CFG.expandOn===0 && !S.ptr.touch){ if(!S.hoverT) S.hoverT=setTimeout(()=>{ S.hoverT=null; if(pillZone(8)&&!S.expanded&&!S.lauOpen) expand(); },CFG.hoverDelay); }
      else clearT();
    }
    if(S.expanded && !S.pinned){
      if(inside) S.holdUntil=0;
      if(!inside && !S.ask.active && !(S.holdUntil>S.now) && !(S.edit&&S.edit.k!=='lau')){ if(!S.leaveT) S.leaveT=setTimeout(()=>{ S.leaveT=null; if(!pillZone(10)&&!S.dragging&&!S.ask.active&&!(S.holdUntil>S.now)&&!(S.edit&&S.edit.k!=='lau')) collapse(); },350); }
      else clearL();
    } else clearL();
  }
  svg.addEventListener('pointermove',e=>{ setPtr(e); pointerLogic(); });
  svg.addEventListener('pointerleave',e=>{ if(e.pointerType==='touch') return; S.ptr.in=false; pointerLogic(); });
  // Activate on pointerup (not "click"): the SVG is redrawn every frame, so a slow click would lose its target.
  let down=null;
  svg.addEventListener('pointerdown',e=>{ if(e.button!==0) return; audio(); setPtr(e); down={x:e.clientX,y:e.clientY}; });
  svg.addEventListener('pointerup',e=>{
    if(e.button!==0||!down) return; const d=down; down=null;
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>10) return;
    setPtr(e); const P=S.ptr, h=hitTest(P.lx,P.ly);
    if(!S.expanded && !S.lauOpen){ if(pillZone(8)) expand(); return; }
    if(S.lauOpen){ onClick(h,P); return; }
    if(!pillZone(0) && !h){ if(P.touch && !S.pinned) collapse(); else if(S.edit) stopEdit(); return; }
    onClick(h,{lx:P.lx,ly:P.ly});
  });
  svg.addEventListener('auxclick',e=>{ setPtr(e); if(e.button===1){ onAux(hitTest(S.ptr.lx,S.ptr.ly),1); e.preventDefault(); } });
  svg.addEventListener('mousedown',e=>{ if(e.button===1 && S.hover && S.hover.t==='crow') e.preventDefault(); });
  svg.addEventListener('contextmenu',e=>{ setPtr(e); const h=hitTest(S.ptr.lx,S.ptr.ly); if(S.expanded&&h&&h.t==='crow'){ onAux(h,2); e.preventDefault(); } });
  svg.addEventListener('wheel',e=>{ setPtr(e); if(!S.expanded&&!S.lauOpen) return; const h=hitTest(S.ptr.lx,S.ptr.ly);
    if(S.lauOpen){ const L=S.lau; if(L.lines.length>MAXLINES){ L.scroll=clamp(L.scroll+(e.deltaY>0?1:-1),0,L.lines.length-MAXLINES); e.preventDefault(); } return; }
    if(pillZone(0) && onWheel(h,e,e.deltaY)){ e.preventDefault(); } },{passive:false});

  // desktop icons + drag & drop onto the shelf
  desk.innerHTML = DESK.map((d,i)=>`<div class="ni-ic" data-i="${i}" title="Drag me onto the notch"><div class="ni-ic-g">${deskIconSvg(d)}</div><span>${d.label}</span></div>`).join('');
  let drag=null;
  desk.addEventListener('pointerdown',e=>{
    const ic=e.target.closest('.ni-ic'); if(!ic||e.button) return; audio();
    drag={i:+ic.dataset.i,x0:e.clientX,y0:e.clientY,active:false,el:ic}; ic.setPointerCapture(e.pointerId); e.preventDefault();
  });
  desk.addEventListener('pointermove',e=>{
    if(!drag) return;
    if(!drag.active && Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)>5){
      drag.active=true; S.dragging=true; clearT(); clearL(); const it=DESK[drag.i];
      ghost.innerHTML=`<div class="ni-ic-g">${deskIconSvg(it)}</div><span>${it.label}</span>`; ghost.hidden=false; drag.el.classList.add('ni-ic-src');
    }
    if(!drag.active) return;
    const rr=root.getBoundingClientRect(); ghost.style.transform=`translate(${e.clientX-rr.left}px,${e.clientY-rr.top}px) translate(-50%,-40%)`;
    setPtr(e); const inZ=pillZone(S.expanded?6:22); S.dragOver=inZ;
    if(inZ && CFG.shelfPeek){ if(!S.expanded) expand(7); else if(S.tab!==7) S.tab=7; }
  });
  const endDrag=(e,cancel)=>{
    if(!drag) return; const d=drag; drag=null;
    if(d.active){
      const ok=S.dragOver&&!cancel; ghost.hidden=true; d.el.classList.remove('ni-ic-src');
      S.dragging=false; S.dragOver=false;
      if(ok){ const it=DESK[d.i]; addTile(it); audio(); uiClick(); if(S.expanded){ S.tab=7; } else { toast('Added to shelf',it.label,7); } }
      setPtr(e); pointerLogic();
    }
  };
  desk.addEventListener('pointerup',e=>endDrag(e,false)); desk.addEventListener('pointercancel',e=>endDrag(e,true));

  // keyboard + clipboard
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey&&e.altKey&&(e.code==='Space')){ e.preventDefault(); if(S.lauOpen) closeLauncher(); else openLauncher(); return; }
    if(e.key==='CapsLock'){ const on=e.getModifierState&&e.getModifierState('CapsLock'); const base=Object.assign({},PEEKS.lock,{line2:on?'On':'Off'}); peek('lock',base); }
    if(e.key==='Escape'&&S.lauOpen&&document.activeElement!==INP) closeLauncher();
  });
  document.addEventListener('pointerdown',e=>{ if(S.lauOpen && !root.contains(e.target)) closeLauncher(); });
  const onCopy=()=>{ if(S.edit||document.activeElement===INP) return; try{ const t=String(window.getSelection()).trim(); if(t&&t.length<=300) addClip(t); }catch(_){} };
  document.addEventListener('copy',onCopy); document.addEventListener('cut',onCopy);

  // run loop
  let running=true, last=performance.now(), acc=0, errd=false;
  const loop=ts=>{
    if(!running){ return; }
    const el=Math.min(0.1,(ts-last)/1000); last=ts; acc+=el;
    const iv=1/[30,60,120][CFG.fps];
    if(acc>=iv-0.002){ try{ step(Math.min(acc,0.05)); svg.innerHTML=frame(); }catch(err){ if(!errd){ errd=true; console.error(err); } } acc=0; }
    requestAnimationFrame(loop);
  };
  const start=()=>{ if(running&&S._on) return; running=true; S._on=true; last=performance.now(); requestAnimationFrame(loop); };
  const stop=()=>{ running=false; S._on=false; };
  if('IntersectionObserver' in window){ new IntersectionObserver(es=>{ es.forEach(en=>{ if(en.isIntersecting) start(); else stop(); }); },{threshold:0}).observe(root); }
  document.addEventListener('visibilitychange',()=>{ if(document.hidden) stop(); else start(); });
  document.fonts && document.fonts.ready && document.fonts.ready.then(()=>{});
  start();

  return {
    S, CFG, peek:(k)=>{ if(S.lauOpen) closeLauncher(); if(S.expanded&&!S.pinned) collapse(); peek(k,null,true); },
    peekInfo:(k,info)=>peek(k,info,true),
    openLauncher:(q)=>{ if(S.lauOpen&&!q) closeLauncher(); else openLauncher(q); },
    expand:(t)=>{ if(S.lauOpen) closeLauncher(); expand(t); S.holdUntil=S.now+6; }, collapse:()=>{ S.pinned=false; collapse(); },
    incoming:()=>{ S.ask.active=true; S.ask.files=2; S.ask.mb=4.1; if(S.lauOpen) closeLauncher(); expand(7); S.tab=7; S.holdUntil=S.now+8; },
    reset:()=>{ S.pinned=false; S.expanded=false; S.scat=null; closeLauncher(); },
    tab:(i)=>{ S.tab=i; },
    demoLauncher:(q)=>{
      if(S.lauOpen) closeLauncher(); openLauncher('');
      let i=0; const iv=setInterval(()=>{ if(!S.lauOpen||S.lau.q!==q.slice(0,i)&&i>0&&S.lau.q.length!==i){ if(!S.lauOpen){clearInterval(iv);return;} }
        i++; S.lau.q=q.slice(0,i); if(INP) INP.value=S.lau.q; lauUpdate(); if(i>=q.length) clearInterval(iv); },55);
    },
  };
}

window.NotchIsland={mount};
})();
