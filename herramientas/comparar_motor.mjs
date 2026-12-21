// Compara el motor libre con Swiss Ephemeris (solo para pruebas; Swiss Ephemeris NO va en la app).
// Uso: node herramientas/comparar_motor.mjs RUTA/a/swisseph-wasm/src/swisseph.js
const SwissEph=(await import(process.argv[2])).default;
import Motor from '../lib/motor/motor.js';
const swe=new SwissEph();await swe.initSwissEph();const m=new Motor();
const fl=swe.SEFLG_SWIEPH|swe.SEFLG_SPEED;
const d=(a,b)=>{let x=((a-b)%360+540)%360-180;return x*3600}; // segundos de arco
const ids=[0,1,2,3,4,5,6,7,8,9,10,11,15];
const N={0:'Sol',1:'Luna',2:'Mercurio',3:'Venus',4:'Marte',5:'Júpiter',6:'Saturno',7:'Urano',8:'Neptuno',9:'Plutón',10:'Nodo medio',11:'Nodo verdadero',AC:'Ascendente',MC:'Medio Cielo',P:'Cúspides Placidus',O:'Cúspides Porfirio',RS:'Retorno solar (segundos de tiempo)',V:'Velocidad (signo)'};
N[15]='Quirón';const err={},err2={};let fut=false;const add=(k,v)=>{((fut?err2:err)[k]??=[]).push(Math.abs(v))};
// semilla fija
let s=12345;const rnd=()=>(s=(s*1103515245+12345)%2147483648)/2147483648;
const casos=[];
const ref=[['Einstein',1879,3,14,11.5-9.983/15,48.4,9.983],['Van Gogh',1853,3,30,11-4.733/15,51.483,4.733]];
for(const r of ref)casos.push(r);
for(let i=0;i<3000;i++){const y=1800+Math.floor(rnd()*600);casos.push(['r',y,1+Math.floor(rnd()*12),1+Math.floor(rnd()*28),rnd()*24,-60+rnd()*120,-180+rnd()*360])}
let velMal=0;
for(const [n,y,mo,da,h,lat,lon] of casos){
  const jd=swe.julday(y,mo,da,h);fut=y>=2100;
  for(const id of ids){const a=swe.calc_ut(jd,id,fl),b=m.calc_ut(jd,id);add(id,d(a[0],b[0]));if(id<10&&Math.sign(a[3])!==Math.sign(b[3])){velMal++;console.log('vel',y,mo,da,N[id],a[3],b[3])}
    if(n!=='r')console.log(n,N[id].padEnd(15),a[0].toFixed(4),b[0].toFixed(4),d(a[0],b[0]).toFixed(1)+'"')}
  for(const hs of ['P','O']){const a=swe.houses(jd,lat,lon,hs),b=m.houses(jd,lat,lon,hs);for(let i=1;i<=12;i++)add(hs,d(a.cusps[i],b.cusps[i]));if(hs==='P'){add('AC',d(a.ascmc[0],b.ascmc[0]));add('MC',d(a.ascmc[1],b.ascmc[1]))}}
  if(y<2399){const sol=swe.calc_ut(jd,0,fl)[0];const j0=swe.julday(y+1,mo,da,0)-4;const a=swe.solcross_ut(sol,j0,swe.SEFLG_SWIEPH),b=m.solcross_ut(sol,j0);add('RS',(a-b)*86400)}
}

const q=(a,p)=>{a=[...a].sort((x,y)=>x-y);return a[Math.floor(p*(a.length-1))]};
for(const [t,E] of [['1800–2099',err],['2100–2400',err2]]){console.log('\n'+t,'(segundos de arco; 60″ = 1′)',E[0].length,'cartas');for(const k of Object.keys(E))console.log(N[k].padEnd(36),'mediana',q(E[k],.5).toFixed(1).padStart(7),' 99%',q(E[k],.99).toFixed(1).padStart(7),' máx',Math.max(...E[k]).toFixed(1).padStart(8));}
console.log('velocidad con signo distinto (retrógrado):',velMal);
