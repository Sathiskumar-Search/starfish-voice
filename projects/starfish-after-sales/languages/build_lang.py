import json, re, os, subprocess, sys, shutil
S='/tmp/claude-0/s/546010440188/scratchpad'
caps=json.load(open('caps.json')); place=json.load(open('place.json')); U=json.load(open('units.json'))
FONTS={'NotoTamil':'tamil','NotoDeva':'devanagari','NotoMal':'malayalam','NotoKan':'kannada','NotoTel':'telugu'}
src=open(f'{S}/sf_as/index.html').read()
for L in (sys.argv[1:] or ['ta','hi','ml','kn','te']):
    d=f'{S}/sf_as_{L}'
    if not os.path.exists(d):
        os.makedirs(d)
        for x in ['node_modules','package.json','hyperframes.json','music.wav']:
            os.symlink(f'{S}/sf_as/{x}', f'{d}/{x}')
        subprocess.run(['cp','-rl',f'{S}/sf_as/assets',d],check=True)
        os.remove(f'{d}/assets/media/talk.mp4'); os.remove(f'{d}/assets/audio/mix.wav'); os.remove(f'{d}/assets/audio/vo.mp3')
    c=caps[L]; fam=c['font']; fk=FONTS[fam]
    shutil.copy(f'{S}/lang/fonts/pk_{fk}/files/noto-sans-{fk}-{fk}-800-normal.woff2', f'{d}/assets/fonts/{fam}.woff2')
    h=src
    h=h.replace('@font-face { font-family:"Mont";', f'@font-face {{ font-family:"{fam}"; src:url("assets/fonts/{fam}.woff2") format("woff2"); font-weight:100 900; font-display:block; }}\n@font-face {{ font-family:"Mont";',1)
    h=h.replace('font:900 70px/1.1 "Mont"; letter-spacing:-0.02em;', f'font:900 62px/1.3 "Mont","{fam}"; letter-spacing:0;')
    h=h.replace('.sub { font:700 58px/1.15 "Mont"; letter-spacing:-0.01em;', f'.sub {{ font:700 54px/1.3 "Mont","{fam}"; letter-spacing:0;')
    for k in ['c1','c2','c3','c4','c5','c6','net_s','dl_s','sp_s']:
        h,n=re.subn(r'(id="%s"[^>]*data-split>).*?(</div>)'%k, lambda m: m.group(1)+c[k]+m.group(2), h); assert n==1,k
    p=place[L]
    # split u1 and u3 caption change points by char share
    s1=U[L][0]; a=p[0][0]; b=p[0][1]
    cut=a+(b-a)*(len(re.split(r'[.?।!]',s1)[0])+1)/len(s1)
    h=h.replace('cap("#c1", 0.1, 1.25);',f'cap("#c1", 0.1, {cut-0.05:.2f});').replace('cap("#c2", 1.3, 2.8);',f'cap("#c2", {cut:.2f}, 2.84);')
    a,b=p[2][0],p[2][1]; m=a+(b-a)*0.45
    h=h.replace('cap("#c3", 4.45, 6.3);',f'cap("#c3", 4.45, {m-0.05:.2f});').replace('cap("#c4", 6.35, 8.15);',f'cap("#c4", {m:.2f}, 8.15);')
    h=h.replace('cap("#c5", 12.04, 14.85);',f'cap("#c5", {p[4][0]:.2f}, 14.9);')
    h=h.replace('cap("#c6", 43.02, 45.25);',f'cap("#c6", {p[17][0]:.2f}, 45.3);')
    h=h.replace('<html lang="en"',f'<html lang="{L}"')
    open(f'{d}/index.html','w').write(h)
    # audio mix
    m=open(f'{S}/sf_as/mix.py').read().replace("'assets/audio/vo.mp3'",f"'{S}/lang/{L}_vo.wav'").replace("'music.wav'",f"'{S}/sf_as/music.wav'").replace("S='assets/sfx/'",f"S='{S}/sf_as/assets/sfx/'").replace("'assets/audio/mix.wav'",f"'{d}/assets/audio/mix.wav'")
    open(f'{d}/mix.py','w').write(m); subprocess.run(['python3',f'{d}/mix.py'],check=True)
    print(L,'built')
