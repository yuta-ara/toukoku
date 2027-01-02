"""Build the exact geometry the maze uses from Sculta's OBJ output."""
import json, os, pathlib, subprocess, tempfile
ROOT=pathlib.Path(__file__).resolve().parents[2]
SRC=ROOT/'tools/maze-assets/src'
OUT=ROOT/'assets/maze/kit-v2.json'
cli=os.environ.get('SCULTA','sculta')
parts={}
for src in sorted(SRC.glob('*.sculta')):
 with tempfile.TemporaryDirectory() as td:
  obj=pathlib.Path(td)/'part.obj'
  subprocess.run([cli,'eval','--out',str(obj),str(src)],check=True)
  vs=[]; faces=[]
  for line in obj.read_text().splitlines():
   p=line.split()
   if p and p[0]=='v': vs.append(tuple(map(float,p[1:4])))
   elif p and p[0]=='f':
    inds=[int(v.split('/')[0])-1 for v in p[1:]]
    for k in range(1,len(inds)-1): faces.extend([inds[0],inds[k],inds[k+1]])
  base=min(v[2] for v in vs)
  parts[src.stem]={'positions':[round(n,5) for x,y,z in vs for n in (x,z-base,-y)],'indices':faces}
OUT.write_text(json.dumps({'version':2,'sculta':'0.6.0','parts':parts},separators=(',',':')))
print(OUT,OUT.stat().st_size)
