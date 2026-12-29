// Startet die fertige Firmware samt F07-Anbindung im echten Espruino mit dem Speicher des Armbands.
// Nur die Bauteile selbst (Display, Sensoren, Taste, Funk) sind nachgestellt. Aufruf: node band/tests/device.mjs <espruino-f07> <espruino-f07min>.
import { execFileSync } from 'node:child_process'
import { mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
const root = new URL('..', import.meta.url).pathname; const { files } = JSON.parse(readFileSync(root + 'firmware/build/bundle.json')); let bad = 0
const dir = '/tmp/band/dev'
for (const bin of process.argv.slice(2)) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
  const app = Buffer.from(files['rb.app'], 'base64').toString('latin1').replace(/\bD(\d+)\b/g, 'PP[$1]').replace(/([:{])setTime\(/, '$1TST(').replace('Date.now()', 'TNW()')
  const part = (raw, f) => { let o = ''; for (let i = 0; i < raw.length; i += 768) o += f(Buffer.from(raw.slice(i, i + 768), 'latin1').toString('base64'), i) + '\n'; return o }
  const put = (n, raw) => part(raw, (b, i) => `S.write("${n}",atob("${b}"),${i},${raw.length});`); const here = x => x.replace('0x4b000', '0x1004b000').replace('307200', '0x1004b000')
  // Das Programm kommt wie beim Einrichten in den festen Bereich, alles andere in den Dateispeicher
  const prog = here(app); if (!prog.includes('0x1004b000')) throw new Error('Adresse nicht gefunden'); const slot = part(prog, (b, i) => `F.write(atob("${b}"),${0x1004b000 + 13 * 4096 + i});`)
  // Auch die Nachbildung liegt im Flash, damit sie den gemessenen Speicher kaum belegt
  const parts = { m1: '', m2: '', m3: '', m4: '' }; const fill = () => writeFileSync(dir + '/a.js', `var S=require("Storage"),F=require("Flash");S.eraseAll();\n` + Object.entries(files).filter(([n]) => n !== 'rb.app').map(([n, b]) => put(n, n === '.bootcde' ? here(Buffer.from(b, 'base64').toString('latin1')) : Buffer.from(b, 'base64').toString('latin1'))).join('') + slot + `S.write("rb.a","0,${prog.length}");print("frei "+S.getFree());\n` + Object.entries(parts).map(([n, c]) => part(c, (b, i) => `F.write(atob("${b}"),${AT[n] + i});`)).join('') + 'quit()'); const AT = { m1: 0x10010000, m2: 0x10014000, m3: 0x10018000, m4: 0x1001c000 }; const at = n => `E.memoryArea(${AT[n]},${parts[n].length})`
  const mock = `
var TOF=0;function TNW(){return Date.now()+TOF}function TST(s){TOF=s*1000-Date.now()}
var KEYV=false,KEYF=null,TX="",ACN=0,HRS=0,LCD=0,LOG={},px=0,ph=7;
function count(n){LOG[n]=(LOG[n]||0)+1}
var PP=[];function PN(n){this.n=n}
PN.prototype.write=function(v){var n=this.n;if(n===25)count("motor"+(v?1:0));if(n===27)count("led"+(v?1:0));if(n===6)PP.dc=v};PN.prototype.read=function(){return this.n===26?KEYV:this.n!==13};PN.prototype.mode=function(){};
[2,3,5,6,7,8,11,13,18,19,20,22,23,25,26,27,28,31].forEach(function(n){PP[n]=new PN(n)});
var SPI1={setup:function(){},write:function(d,cs){if(cs.n!==8)print("FALSCHER CS");if(typeof d==="number"){if(PP.dc)print("DC falsch");if(d===0x2c){px=0;ph=7}else if(d===0x29)count("an");else if(d===0x28)count("aus")}else if(d.byteLength===undefined&&d.length<20){if(!PP.dc)print("DC falsch")}else{var b=new Uint8Array(d),i;px+=b.length;for(i=0;i<b.length;i+=7)ph=(ph*31+b[i])%8388593;if(px===25600)LCD++}}};
function SPI(){this.setup=function(){};this.send=function(d,cs){if(cs.n!==18)print("FALSCHER CS");var r=d[0]&127;if(!(d[0]&128)){count("w"+r+"="+d[1]);return d}if(d.length===2)return [0,r===0?0xf8:r===14?16:0];ACN++;return [0,0,0,0,Math.round(Math.sin(ACN/15.6*11.3)*9)&255,0,32]}}
var analogRead=function(p){if(p.n===5)return 0.165;HRS++;return 0.5+0.004*Math.sin(HRS/25*Math.PI*2*1.2)},analogWrite=function(p,v){count("pwm"+p.n)},digitalPulse=function(){};
var Bluetooth={write:function(s){TX+=s},on:function(e,f){Bluetooth.f=f},setConsole:function(){count("konsole")}},NRF={on:function(e,f){NRF[e]=f},setAdvertising:function(a,b){print("NAME "+b.name)}};
var setWatch=function(f){KEYF=f};${bin.includes('min') ? 'E.sum=undefined;E.convolve=undefined;Array.prototype.shift=undefined;' : ''}E.setConsole=undefined;E.setConsole=function(){};var LoopbackA={setConsole:function(){}};
function key(v){KEYV=v;KEYF({state:v})}
function say(o){var s=JSON.stringify(o)+"\\n",i;for(i=0;i<s.length;i+=20)Bluetooth.f(s.substr(i,20))}
var peak=0;function mem(n){var m=process.memory();if(m.usage>peak)peak=m.usage;print("MEM "+n+" "+m.usage+"/"+m.total)}
setTimeout(function(){mem("start");NRF.connect();say({t:"hi"})},2600);
setTimeout(function(){var c=0;print("CODE");Bluetooth.f("");mem("koppeln")},2900);
`
  const RBC = new Function('E', readFileSync(root + 'firmware/core/analyse.js', 'utf8') + ';return RBC')({}); const CHECK = RBC('Test 1234\n'.repeat(40))
  const steps = `
setTimeout(function(){say({t:"st"});print("OHNE "+TX.trim());TX="";S.write("rb.cfg",'{"key":"abcdef0123","to":30,"hr":10}')},3200);
setTimeout(function(){quit()},3600);`
  // Darin auch zwei Fünf-Minuten-Grenzen: Der erste Wert legt die Datei des Tages an, der zweite kommt dazu
  const steps2 = `
var NB=0;
setTimeout(function(){NRF.connect();say({t:"hi",k:"abcdef0123"});NB=Math.ceil(Date.now()/3e5)*300;if(NB%86400===82800)NB+=300;say({t:"time",s:NB-6,z:60})},2700);
setTimeout(function(){say({t:"time",s:NB+297,z:60})},11000);
setTimeout(function(){var l=NB+3600,d=Math.floor(l/86400),i=Math.floor(l%86400/300),f=E.memoryArea(0x1004b000+(Math.floor(d/3)%8*4096+d%3*1152)|0,1152);print("WERTE "+f.length+" "+[i-2,i-1,i,i+1].map(function(j){return f&&j>=0&&f.substr(j*4,4)!=="\\xff\\xff\\xff\\xff"?1:0}).join(""))},16000);
setTimeout(function(){var i,n=30;say({t:"wo",id:"plan1",b:Math.floor(Date.now()/1000),n:n});for(i=0;i<n;i++)say({t:"ws",i:i,x:"Schr\\xE4gbankdr\\xFCcken Kurzhantel|A|"+(i+1)+"/30|82,5 kg|8-10 Wdh.|90"});mem("training")},3200);
setTimeout(function(){key(true)},4000);setTimeout(function(){key(false);mem("pause")},4800);
setTimeout(function(){say({t:"get",k:Math.floor(Date.now()/864e5),o:0});mem("abruf")},5200);
setTimeout(function(){say({t:"end",w:"plan1"});mem("ende")},16500);
setTimeout(function(){var a="",i;for(i=0;i<20;i++)a+="Test 1234\\n";E.reboot=function(){print("NEUSTART")};TX="";say({t:"up",o:0,z:400,b:btoa(a)});say({t:"up",o:200,z:400,b:btoa(a),c:1});print("SUMME ABGELEHNT "+TX.replace(/\\s+/g," ")+S.read("rb.a"));TX="";say({t:"up",o:0,z:400,b:btoa(a)});say({t:"up",o:200,z:400,b:btoa(a),c:${CHECK}});print("UPDATE "+TX.replace(/\\s+/g," ")+S.read("rb.a"))},17000);
setTimeout(function(){print("TX "+TX.split("\\n").map(function(x){return x.substr(0,70)}).join(" ~ "));print("LOG "+JSON.stringify(LOG));print("BILDER "+LCD+" HR "+HRS);print("PEAK "+peak);quit()},19500);`
  // Dauerbetrieb: 30 Trainings mit je 24 Sätzen schreiben mehr, als hineinpasst. Espruino muss also mindestens einmal aufräumen. Der Dateispeicher darf dabei nie voll laufen.
  const steps3 = `
var N=0,BAD=0,WE="";Bluetooth.write=function(s){if(s.indexOf('"we"')>0)WE=s};setTimeout(function(){NRF.connect();say({t:"hi",k:"abcdef0123"});say({t:"time",s:1767000000,z:60})},2700);
function once(){var i,id="t"+N;WE="";try{say({t:"wo",id:id,b:1767000000+N*100,n:24});for(i=0;i<24;i++)say({t:"ws",i:i,x:"Bankdr\xFCcken|A|"+(i+1)+"/24|82,5 kg|8 Wdh.|90"});for(i=1;i<24;i++){say({t:"pos",w:id,i:i});say({t:"ak",w:id,i:i-1})}say({t:"cfg",c:{face:N%4}});say({t:"end",w:id});if(WE.indexOf('"'+id+'"')<0)BAD++;if(N%2)say({t:"dw",id:id})}catch(e){BAD++;print("FALSCH "+e)}
if(++N<30)setTimeout(once,300);else{say({t:"st"});print("DAUER "+N+" "+BAD+" frei "+S.getFree()+" "+S.list().length+" "+S.read("rb.cfg").substr(0,12));mem("dauer");quit()}}
setTimeout(once,3200);`
  const [base, first] = mock.split(/(?=setTimeout\(function\(\)\{mem\("start"\))/); parts.m1 = base; parts.m2 = first + steps; parts.m3 = steps2; parts.m4 = steps3; for (const k in parts) parts[k] = parts[k].trim(); fill()
  const boot = n => `var S=require("Storage");S.erase("rb.n");eval(${at('m1')});mem("Nachbildung");eval(S.read(".bootcde"));eval(${at(n)});`
  writeFileSync(dir + '/b.js', boot('m2')); writeFileSync(dir + '/c.js', boot('m3')); writeFileSync(dir + '/d.js', boot('m4'))
  // Stille, offene Eingabe: Am Ende einer Eingabe bricht die PC-Fassung von Espruino sonst gelegentlich ab. Am Armband gibt es diesen Teil nicht.
  execFileSync('mkfifo', [dir + '/in']); const quiet = openSync(dir + '/in', 'r+')
  const run = (f, i) => { try { return execFileSync(bin, [f], { cwd: dir, stdio: [quiet, 'pipe', 'pipe'], encoding: 'latin1', timeout: 120000, maxBuffer: 1e8 }) } catch (e) { return String(e.stdout) + ' [Abbruch ' + (e.signal ?? e.status) + ']' } }
  // Befüllen in kleinen Teilen, sonst passt schon das Skript nicht in den Speicher
  const lines = readFileSync(dir + '/a.js', 'latin1').split('\n'); const o = []; for (let i = 0; i < lines.length; i += 18) { writeFileSync(dir + '/a1.js', (i ? 'var S=require("Storage"),F=require("Flash");\n' : '') + lines.slice(i, i + 18).join('\n') + ';quit()'); o.push(run('a1.js')) }
  o.push(run('b.js'), run('d.js'), run('c.js')); const all = o.map(x => x.replace(/^[^]*?Donate/, '')).join('\n'); console.log('==', bin.split('/').pop()); console.log(all.replace(/>?\S?\x1b\[[DJ]/g, '').split(/[\r\n]+/).filter(l => /frei|DAUER|WERTE|SUMME|UPDATE|NEUSTART|MEM|NAME|OHNE|TX|LOG|BILDER|PEAK|FALSCH|falsch|Uncaught|MEMORY|ERROR|Abbruch|ASSERT/.test(l)).map(l => l.slice(0, 900)).join('\n'))
  if (/Uncaught|MEMORY|FALSCH|falsch|Abbruch|ASSERT/.test(all) || !/PEAK/.test(all) || !/WERTE 1152 0110/.test(all) || !/UPDATE .*1,400/.test(all) || !/DAUER 30 0 /.test(all) || !/NEUSTART/.test(all)) bad++
}
process.exit(bad ? 1 : 0)
