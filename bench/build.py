# final numbers -> index page, and the short version for the Tachyon site.  python3 build.py
import json, math, re, shutil
import os
E=os.path.dirname(os.path.abspath(__file__))+'/'; O=E+'../site/speed/'; os.makedirs(O,exist_ok=True); a=json.load(open(E+'results.json')); o=json.load(open(E+'results-1.0.1.json')) # four runs of everything, and of Tachyon 1.0
T=['still','moving','crowd','sprites']; D={}; OLD={}
for t in T:
    D[t]={}
    for k in sorted(a[t],key=lambda k:['tachyon','three','babylon','playcanvas','pixi','phaser'].index(k.split()[0])):
        runs=a[t][k]; D[t][k]=[round(min(r[0] for r in runs),3),round(min(r[1] for r in runs),1)]
    runs=[r for k,l in o[t].items() if 'WebGL' in k for r in l]; OLD[t]=[round(min(r[0] for r in runs),3),round(min(r[1] for r in runs),1)]
chrome=open(E+'chrome-version.txt').read().strip()
s=open(E+'page.html').read().replace('/*DATA*/{}','/*DATA*/'+json.dumps(D)).replace('/*OLD*/{}','/*OLD*/'+json.dumps(OLD)).replace('/*WHEN*/',f'Best of four runs each on 28 December 2026, Chrome {chrome}, no graphics card.')
open(O+'index.html','w').write(s)
c=open(E+'bench.js').read().replace("'./tachyon/dist/tachyon.min.js'","'./tachyon.min.js'")
c=c.replace("const mid = a =>","""// whole = time per finished frame (CPU + GPU), from bursts of frames with one wait at the end of each burst
export async function onDevice(engine, mode, test, n, host, bursts = 6, size = 5) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; host.replaceChildren(cv);
  const run = await ENGINES[engine].modes[mode](cv, test, n), rest = () => new Promise(r => setTimeout(r, 8)); let t = 0, whole = 0, js = 0;
  try {
    for (let k = 0; k < 30; k++) { run.frame(t += .02); if (k % 5 === 4) { await run.sync(); await rest(); } }
    for (let b = 0; b < bursts; b++) { const a = performance.now(); let c = 0; for (let k = 0; k < size; k++) { const x = performance.now(); run.frame(t += .02); c += performance.now() - x; } await run.sync(); whole += performance.now() - a; js += c; await rest(); }
  } finally { try { run.end(); } catch {} cv.remove(); }
  return { js: js / bursts / size, whole: whole / bursts / size };
}

const mid = a =>""",1)
c=c.replace("pixi: () => once('px', async () => { await script(url('pixi.js', 'dist/pixi.min.js'));","pixi: () => once('px', async () => { await script(url('pixi.js', 'dist/pixi.min.js')); try { new Function(''); } catch { await script(url('pixi.js', 'dist/packages/unsafe-eval.min.js')); }")
c=re.sub(r"\n// ---- Tachyon 0\.1, for the before and after ----\nasync function old.*?\n}\n(?=\n// ---- Tachyon ----)","\n",c,flags=re.S).replace("  old: { name: 'Tachyon 0.1', tests: three4, modes: { WebGPU: old } },\n","").replace("  old: () => once('ty0', () => import(new URL('./src/tachyon.js', import.meta.url))),\n","")
open(O+'bench.js','w').write(c); [shutil.copy(E+f,O+f.split('/')[-1]) for f in ('../dist/tachyon.min.js','demo.js','poster.jpg')]
# ---- what it all says ----
def rows(rule,m,gpu=None):
    R={}
    for t in T:
        for k,v in D[t].items():
            e=k.split()[0]
            if gpu and k.split()[1]!=gpu: continue
            if 'shader' in k and rule!='shader' or 'batched' in k and rule=='normal': continue
            R.setdefault(e,{}); R[e][t]=min(R[e].get(t,1e9),v[m])
    return R
def score(rule,m,gpu=None):
    R=rows(rule,m,gpu); best={t:min(R[e].get(t,1e9) for e in R) for t in T}; return dict(sorted(((e,round(100*math.exp(sum(math.log(best[t]/R[e][t]) for t in T)/4),1)) for e in R if len(R[e])==4),key=lambda x:-x[1]))
for m,n in ((1,'WHOLE FRAME'),(0,'APP TIME')):
    print(n)
    for r in('normal','best','shader'): print('  ',r,score(r,m)); print('      ',{e:{t:v for t,v in x.items()} for e,x in rows(r,m).items()})
for g in ('WebGL','WebGPU'): print(g,{r:score(r,1,g) for r in ('normal','best','shader')},{r:score(r,0,g) for r in ('normal','best','shader')})
print('OLD',OLD); W=rows('best',1); N=rows('normal',0)
S=score('best',1); second=list(S)[1]; NAME={'three':'Three.js','babylon':'Babylon.js','playcanvas':'PlayCanvas','tachyon':'Tachyon'}
crowd=sorted(((e,W[e]['crowd']) for e in NAME),key=lambda x:x[1])
json.dump({'title':'100,000 boxes, all moving','text':'Time to finish one frame, less is better, with every engine using its best built-in settings. Over all four tests in the speed index, Tachyon comes out %.1f times as fast as %s, the next one.'%(S['tachyon']/S[second],NAME[second]),'bars':[[NAME[e],v,e=='tachyon'] for e,v in crowd],'note':f'Measured on 28 December 2026 in Chrome {chrome} on a computer without a graphics card, so the processor did the drawing for every engine. A real graphics chip will be far quicker for all of them, and could change the order.'},open(E+'../speed.json','w'))
