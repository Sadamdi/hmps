/**
 * Memainkan game lari Enco dengan pemain otomatis dan memotret tiap bonus.
 * Jalankan dulu halamannya: MAINT_PORT=5077 MAINT_HOST=127.0.0.1 node ops/maintenance/server.cjs
 */
import { buka, hal, cek, tutup, S } from './dasar.mjs';
const br=await buka();
await Promise.all([['pc',{jam:12}],['hp',{hp:true,jam:16}],['malam',{hp:true,jam:20}]].map(async([n,o])=>{
const p=await hal(br,o);
await p.route('http://127.0.0.1:5077/',async r=>{
const h=await r.fetch();
await r.fulfill({response:h,status:200,body:(await h.text()).replace("const setState = (next)","window.__g=()=>({game,x:encoX(),state,press,release,duck,OBSTACLES,ahead:ahead(),boxOf});\n	const setState = (next)")})});
await p.goto('http://127.0.0.1:5077/');
await p.waitForTimeout(700);
await p.getByRole('button',{name:'Main bareng Enco'}).click();
await p.evaluate(()=>{window.__lihat={};window.__main=0;window.__mati=[];
let d=0;
const awal=()=>{__g().game.dist=310;__g().game.bonus=315};awal();
setInterval(()=>{
const {game:g,x,state,press,release,duck,boxOf}=window.__g();
if(state==='over'){
const b=document.querySelector('.er-over:not([hidden]) .er-main');
if(b&&!b.disabled){window.__mati.push(g.by+' '+Math.floor(g.dist));window.__main++;b.click();awal()}return}for(const t of g.things)window.__lihat[t.name]=1;
const m=g.things.filter(t=>t.kind==='block'&&!t.flung&&!t.passed).map(t=>({t,b:boxOf(t)})).filter(o=>o.b[0]+o.b[2]>x-.3).sort((a,b)=>a.b[0]-b.b[0])[0];
const jauh=m?(m.b[0]-x-.22)/g.speed:9;
if(m&&m.t.name==='drone'){
if(jauh<.22&&!g.slide){release();duck(true);d=1}}else{
if(d){duck(false);d=0}const h=m?m.b[1]+m.b[3]:0;
if(jauh<(h>1?.24:.17)&&jauh>-.05&&g.y<=0)press();
if(g.vy<-1&&g.y>0)release();
if(m&&jauh<.05&&g.y<h+.1&&g.vy<0&&g.jumps===1)press()}if(d&&(!m||m.t.name!=='drone')){duck(false);d=0}},8)});
let foto=0;
const cari={kopi:0,helm:0,drone:0,server:0};
for(let i=0;i<120;i++){
await p.waitForTimeout(400);
const s=await p.evaluate(()=>{
const {game:g,state}=window.__g();
return{t:g.turbo>0,h:g.helm,m:g.magnet>0,s:g.slide,d:g.dist,st:state,srv:g.things.some(t=>t.name==='server'&&t.x<4)}});
for(const [k,v] of [['turbo',s.t],['helm',s.h],['magnet',s.m],['luncur',s.s],['server',s.srv]])if(v&&!cari[k]&&s.st==='play'){cari[k]=1;
await p.screenshot({path:`${S}/bot-${n}-${k}.png`});foto++}}
console.log(n,await p.evaluate(()=>({main:__main,mati:__mati.join(' | '),kini:Math.floor(__g().game.dist),misi:document.querySelector('.er-mission').textContent,lihat:Object.keys(__lihat).join(' ')})),'foto',foto);
cek(n+' tanpa galat',!p.galat.length,p.galat.slice(0,3))}));
await tutup(br);
