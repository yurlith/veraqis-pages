#!/usr/bin/env python3
"""Render the bilingual slide frames and synchronized MP4s.
Requires Pillow and ffmpeg. Source narrations live in decks.json; recordings are inputs.
Run: python render.py --slides /path/to/frames --audio /path/to/m4a --out /path/to/videos.
No audio is synthesized or silently omitted.
"""
import argparse, json, math, subprocess, textwrap
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
ROOT=Path(__file__).resolve().parent
DATA=json.loads((ROOT/'decks.json').read_text())
NAVY='#161837'; PANEL='#282454'; PAPER='#fff8e9'; MINT='#77efd0'; GOLD='#ffcf62'; ORANGE='#ff805d'; LILAC='#b7a6ff'; DIM='#c9c3f5'
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(n,b=False):return ImageFont.truetype(BOLD if b else FONT,n)
def wrap(draw,txt,f,w):
    lines=[];line=''
    for word in txt.split():
        t=(line+' '+word).strip()
        if draw.textlength(t,font=f)>w and line:lines.append(line);line=word
        else:line=t
    return lines+[line] if line else lines
def fitted(draw,txt,box,maxsize=52,minsize=26,b=False,fill=PAPER,align='left'):
    x,y,w,h=box
    for n in range(maxsize,minsize-1,-1):
        f=font(n,b); lines=wrap(draw,txt,f,w); delta=round(n*1.28)
        if len(lines)*delta<=h and all(draw.textlength(l,font=f)<=w for l in lines):break
    else:raise ValueError('Text does not fit: '+txt)
    for i,l in enumerate(lines):
        draw.text((x+w/2 if align=='center' else x,y+i*delta),l,font=f,fill=fill,anchor='mt' if align=='center' else 'lt')
    return len(lines)*delta
def label(d,txt,x,y,n=35,fill=PAPER,b=True):
    d.text((x,y),txt,font=font(n,b),fill=fill,anchor='mm')
def line(d,pts,color=LILAC,w=8):d.line(pts,fill=color,width=w,joint='curve')
def arrow(d,a,b,color=MINT,w=7):
    line(d,[a,b],color,w); ang=math.atan2(b[1]-a[1],b[0]-a[0]); r=20
    d.polygon([b,(b[0]-r*math.cos(ang-.55),b[1]-r*math.sin(ang-.55)),(b[0]-r*math.cos(ang+.55),b[1]-r*math.sin(ang+.55))],fill=color)
def disc(d,x,y,r,color,outline=None,w=3):d.ellipse((x-r,y-r,x+r,y+r),fill=color,outline=outline,width=w)
def box(d,x,y,w,h,color,outline=None,r=16):d.rounded_rectangle((x,y,x+w,y+h),radius=r,fill=color,outline=outline,width=4)
def resistor(d,x,y,w=130,t='R'):
    line(d,[(x-w/2-25,y),(x-w/2,y)],LILAC);box(d,x-w/2,y-24,w,48,PANEL,ORANGE,4);line(d,[(x+w/2,y),(x+w/2+25,y)],LILAC)
    label(d,t,x,y,25,ORANGE)
def battery(d,x,y,vertical=True,v='',rev=False):
    if vertical:
        line(d,[(x,y-65),(x,y-25)]);a,b=(18,33) if rev else (33,18);line(d,[(x-a,y-25),(x+a,y-25)],GOLD,9);line(d,[(x-b,y+20),(x+b,y+20)],GOLD,9);line(d,[(x,y+20),(x,y+65)])
        label(d,'−' if rev else '+',x-57,y-30,30,GOLD);label(d,'+' if rev else '−',x-57,y+22,30,GOLD)
        if v:label(d,v,x+78,y,28,GOLD)
    else:
        line(d,[(x-65,y),(x-25,y)]);line(d,[(x-25,y-33),(x-25,y+33)],GOLD,9);line(d,[(x+20,y-18),(x+20,y+18)],GOLD,9);line(d,[(x+20,y),(x+65,y)])
        label(d,'+',x-27,y-62,26,GOLD);label(d,'−',x+20,y-62,26,GOLD)
def switch(d,x,y,on):
    line(d,[(x-90,y),(x-58,y)]);line(d,[(x+58,y),(x+90,y)]);disc(d,x-58,y,9,MINT);disc(d,x+58,y,9,MINT)
    line(d,[(x-58,y),(x+58,y if on else y-63)],MINT,9)
def circuit(d,on=True,kind='R',v='3 V',r='3 Ω',reverse=False):
    x1,x2,y1,y2=245,835,300,525
    line(d,[(x1,355),(x1,y1),(450,y1)]);switch(d,540,y1,on);line(d,[(630,y1),(x2,y1),(x2,y2),(630,y2)])
    line(d,[(450,y2),(x1,y2),(x1,485)]);battery(d,x1,420,True,v,reverse)
    if kind=='lamp':
        line(d,[(450,y2),(505,y2)]);line(d,[(575,y2),(630,y2)]);disc(d,540,y2,36,GOLD if on else PANEL,PAPER,4);line(d,[(520,y2-20),(560,y2+20)],NAVY if on else PAPER,6);line(d,[(520,y2+20),(560,y2-20)],NAVY if on else PAPER,6)
    else:resistor(d,540,y2,130,r)
    if on:
        if reverse:arrow(d,(685,335),(415,335),GOLD)
        else:arrow(d,(415,335),(685,335),GOLD)
def graph(d,decay=False,thermal=False):
    x,y,w,h=220,540,640,245
    arrow(d,(x,y),(x+w+20,y),DIM);arrow(d,(x,y),(x,y-h-20),DIM);label(d,'t',x+w+32,y+21,30)
    label(d,'T' if thermal else 'I',x-36,y-h,31,MINT)
    if decay:pts=[(x+int(w*i/100),y-int(h*math.exp(-4*i/100))) for i in range(101)]
    else:pts=[(x+int(w*i/100),y-int(h*(1-math.exp(-4*i/100)))) for i in range(101)]
    line(d,pts,MINT,10)
    if not thermal:
        tx=x+w/4;yy=y-h*(math.exp(-1) if decay else (1-math.exp(-1)))
        line(d,[(tx,y),(tx,yy)],GOLD,3);disc(d,tx,yy,7,GOLD);label(d,'τ',tx,y+32,30,GOLD)
        label(d,'0.368' if decay else '0.632',tx+83,yy-25,28,GOLD)
def loop(d,x,y,r,ccw=True):
    d.ellipse((x-r,y-r,x+r,y+r),outline=ORANGE,width=11)
    arrow(d,(x+int(r*.65),y-int(r*.76)),(x-int(r*.06),y-r),GOLD,6) if ccw else arrow(d,(x-int(r*.65),y-int(r*.76)),(x+int(r*.06),y-r),GOLD,6)
    disc(d,x,y,24,PANEL,MINT,5);label(d,'•' if ccw else '×',x,y,47,MINT)
def diagram(d,slide,lang,i,key):
    typ=slide['diagram']; labels=[p.split('|')[lang=='en'] if '|' in p else p for p in slide['labels']]
    # Draw exact schematic primitives; text is rendered independently in the active language.
    if typ=='metal':
        box(d,130,315,820,210,'#6c3c39',ORANGE,24)
        for row in range(2):
            for col in range(8):
                x=187+col*100;y=359+row*118;disc(d,x,y,25,ORANGE);label(d,'+',x,y,28,NAVY)
        for col in range(8):
            x=175+col*102; y=420;disc(d,x,y,19,MINT);label(d,'−',x,y,24,NAVY)
        line(d,[(540,285),(540,550)],PAPER,4);arrow(d,(360,280),(510,280),GOLD);arrow(d,(720,280),(570,280),GOLD)
    elif typ=='battery':
        box(d,245,325,590,185,PAPER,None,30);box(d,245,325,272,185,GOLD,None,30);box(d,215,380,30,75,GOLD,None,5);label(d,'+',385,418,110,NAVY);label(d,'−',665,418,110,NAVY)
    elif typ in ('open','closed','direction','reverse','power'):
        circuit(d,typ!='open','lamp' if key in ('battery','wiring','current') else 'R',v='6 V' if typ=='power' else '3 V',r='6 Ω' if typ=='power' else '3 Ω',reverse=typ=='reverse')
        if typ in ('direction','reverse'):
            arrow(d,(700,385),(380,385),MINT) if typ=='direction' else arrow(d,(380,385),(700,385),MINT)
            fitted(d,labels[0],(220,343,640,39),29,20,True,GOLD,'center');fitted(d,labels[1],(220,400,640,39),29,20,True,MINT,'center')
    elif typ=='charge':
        box(d,135,327,810,150,PANEL,MINT,20);line(d,[(540,285),(540,520)],PAPER,5)
        for x in (240,400,600):disc(d,x,400,31,GOLD);label(d,'+',x,400,40,NAVY)
        arrow(d,(300,510),(780,510),GOLD);label(d,'3 C',540,288,41,GOLD);label(d,'3 s',540,552,40,MINT)
    elif typ=='symbols':
        battery(d,240,420,False);resistor(d,540,420,145,'R');switch(d,820,420,False)
    elif typ=='junction':
        for x in (320,760):line(d,[(x-115,420),(x+115,420)]);line(d,[(x,305),(x,535)])
        disc(d,320,420,13,MINT);disc(d,760,420,12,PANEL);line(d,[(645,420),(875,420)])
    elif typ in ('voltmeter','probe'):
        box(d,370,280,340,118,PANEL,MINT,24);label(d,('−6 V' if i==1 else '0 V' if i==2 else '+6 V'),540,338,56,MINT)
        battery(d,540,505,False)
        if i==1:
            line(d,[(430,398),(430,440),(780,455),(780,505),(605,505)],ORANGE,8);line(d,[(650,398),(650,430),(300,465),(300,505),(475,505)],DIM,8)
        elif i==2:
            line(d,[(430,398),(300,455),(300,505),(475,505)],ORANGE,8);line(d,[(650,398),(650,430),(350,470),(350,505),(475,505)],DIM,8);disc(d,475,505,10,MINT)
        else:
            line(d,[(430,398),(300,455),(300,505),(475,505)],ORANGE,8);line(d,[(650,398),(780,455),(780,505),(605,505)],DIM,8)
    elif typ=='compare':
        for j,x in enumerate((320,760)):
            box(d,x-180,290,360,240,PANEL,LILAC)
            v=labels[j] if j<len(labels) else ''
            fitted(d,v,(x-165,314,330,50),43,25,True,GOLD,'center')
            r=['3 Ω','6 Ω'] if key=='resistance' and i<2 else ['6 Ω','12 Ω'] if key=='resistance' else ['3 Ω','3 Ω']
            resistor(d,x,420,145,r[j])
            amp=['2 A','1 A'] if key=='resistance' and i<2 else ['1 A','0.5 A'] if key=='resistance' else ['1 A','2 A']
            label(d,amp[j],x,510,27,MINT)
            arrow(d,(x-115,480),(x+115,480),MINT)
    elif typ=='series':
        # Battery on left, two horizontal resistors in one loop.
        line(d,[(225,355),(225,300),(855,300),(855,510),(730,510)]);battery(d,225,420,True,'6 V')
        line(d,[(225,485),(225,510),(350,510)]);resistor(d,440,510,120,labels[0] if labels else 'R1');resistor(d,640,510,120,labels[1] if len(labels)>1 else 'R2');line(d,[(525,510),(555,510)])
        arrow(d,(365,340),(710,340),GOLD)
    elif typ=='parallel':
        battery(d,200,420,True,'6 V');line(d,[(200,355),(200,300),(840,300),(840,365)]);line(d,[(200,485),(200,540),(840,540),(840,475)])
        for x in [570,840]:
            line(d,[(x,300),(x,386)]);box(d,x-28,385,56,90,PANEL,ORANGE,4);line(d,[(x,475),(x,540)]);label(d,'3 Ω',x-62,430,26,ORANGE);arrow(d,(x+64,373),(x+64,482),MINT);label(d,'2 A',x+65,335,27,MINT)
        for z in [(570,300),(570,540)]:disc(d,*z,10,GOLD)
    elif typ=='energy':
        for j in range(3):
            x=240+j*300;box(d,x-115,340,230,165,GOLD,None,15);label(d,'6 J',x,422,52,NAVY);label(d,f'{j+1} s',x,535,31,DIM)
    elif typ=='bands':
        line(d,[(160,420),(920,420)],DIM,13);box(d,320,350,440,140,'#d7bf8c',None,48)
        for j,c in enumerate(('#75462b','#171717','#db3836','#d19f32')):box(d,380+j*91,350,32,140,c,None,2)
    elif typ=='pot':
        resistor(d,540,365,480,'1 kΩ');arrow(d,(420,490),(420,400),MINT);line(d,[(420,490),(420,535),(700,535)],MINT,6);label(d,'1.5 V',780,535,34,MINT);label(d,'0 V',245,365,30,GOLD);label(d,'6 V',835,365,30,GOLD)
    elif typ=='wire':
        for y,h in ((345,58),(470,100)):
            box(d,245,y-h/2,590,h,'#a9573a',ORANGE,24);arrow(d,(280,y),(800,y),GOLD)
        label(d,'A₁',875,345,34,MINT);label(d,'A₂',875,470,34,MINT)
    elif typ=='cells':
        battery(d,390,420,False);battery(d,690,420,False);line(d,[(455,420),(625,420)]);label(d,'1.5 V',390,525,33,GOLD);label(d,'1.5 V',690,525,33,GOLD)
    elif typ=='fuse':
        for x,on in [(320,True),(760,False)]:
            box(d,x-150,360,300,120,PANEL,DIM);line(d,[(x-210,420),(x-100,420)],GOLD);line(d,[(x+100,420),(x+210,420)],GOLD)
            if on:line(d,[(x-100,420),(x+100,420)],ORANGE,11)
            else:line(d,[(x-100,420),(x-25,410)],ORANGE,11);line(d,[(x+25,430),(x+100,420)],ORANGE,11)
    elif typ=='meters':
        # Three separate schematic snippets: V across R, A inline, isolated ohmmeter across R.
        for x,unit in zip([250,540,830],['V','A','Ω']):
            if unit=='A':
                line(d,[(x-125,420),(x-55,420)]);disc(d,x-20,420,36,PANEL,MINT,5);label(d,'A',x-20,420,37,MINT)
                line(d,[(x+16,420),(x+35,420)]);resistor(d,x+78,420,62,'R')
            else:
                resistor(d,x,490,100,'R');line(d,[(x-75,490),(x-75,355),(x-36,355)]);line(d,[(x+75,490),(x+75,355),(x+36,355)])
                disc(d,x,355,36,PANEL,MINT,5);label(d,unit,x,355,37,MINT)
    elif typ=='thermal':
        x,y,w,h=220,540,640,230
        arrow(d,(x,y),(x+w+22,y),DIM);arrow(d,(x,y),(x,y-h-20),DIM);label(d,'T',x-36,y-h,31,MINT);label(d,'t',x+w+35,y+20,30)
        mid=x+w/2;peak=h*(1-math.exp(-3));rise=[(x+w/2*k/100,y-h*(1-math.exp(-3*k/100))) for k in range(101)]
        cool=[(mid+w/2*k/100,y-peak*math.exp(-3*k/100)) for k in range(101)]
        line(d,rise,ORANGE,9);line(d,cool,MINT,9);line(d,[(mid,y),(mid,y-peak)],GOLD,3);label(d,'OFF',mid,290,27,GOLD)
    elif typ=='field':
        for r in (65,110,158):
            d.ellipse((540-r,420-r,540+r,420+r),outline=MINT,width=5)
            arrow(d,(540+r-6,420+24),(540+r,420-17),MINT,5)
        disc(d,540,420,32,PANEL,GOLD,5);label(d,'•',540,420,48,GOLD)
        line(d,[(540,420),(835,420)],DIM,3);disc(d,619,420,8,GOLD);disc(d,698,420,8,GOLD)
    elif typ in ('loop','loops','coil'):
        if typ=='loop':loop(d,540,420,120)
        elif typ=='loops':
            loop(d,320,420,112);loop(d,760,420,112,False if i==3 else True)
            label(d,'+' if i!=3 else '±',540,420,50,GOLD)
        else:
            for x in range(350,751,65):d.ellipse((x-45,325,x+45,515),outline=ORANGE,width=9)
            arrow(d,(200,420),(900,420),MINT,8)
    elif typ in ('rl','decay'):graph(d,typ=='decay')
    else:
        for j,l in enumerate(labels):
            box(d,180,280+j*90,720,76,NAVY,LILAC,16);fitted(d,l,(198,298+j*90,684,54),42,28,True,GOLD,'center')
    if typ not in ('direction','reverse','formula') and labels:
        n=len(labels);tw=890/n
        for j,l in enumerate(labels):fitted(d,l,(95+j*tw,585,tw-12,60),29,19,True,DIM,'center')
def frame(key,i,lang):
    deck=DATA[key];s=deck['slides'][i];im=Image.new('RGB',(1080,1080),NAVY);d=ImageDraw.Draw(im)
    label(d,'VERAQIS  /  '+('ЭЛЕКТРИЧЕСТВО' if lang=='ru' else 'ELECTRICITY'),260,51,25,MINT)
    label(d,f'{i+1} / {len(deck["slides"])}',960,51,29,DIM)
    box(d,60,82,960,7,PANEL,None,3);box(d,60,82,int(960*(i+1)/len(deck['slides'])),7,MINT,None,3)
    fitted(d,s['title'][lang],(58,108,964,132),56,36,True,PAPER,'center')
    box(d,54,242,972,419,PANEL,None,30);diagram(d,s,lang,i,key)
    if s['formula']:fitted(d,s['formula'],(68,680,944,82),43,27,True,MINT,'center')
    top=774 if s['formula'] else 694
    fitted(d,s['narration'][lang],(78,top,924,1034-top),37,27,False,PAPER,'left')
    return im
def timecode(t):
    return f'{int(t//3600):02}:{int(t//60)%60:02}:{int(t)%60:02}.000'
def main():
    p=argparse.ArgumentParser();p.add_argument('--slides',type=Path,required=True);p.add_argument('--audio',type=Path);p.add_argument('--out',type=Path);p.add_argument('--only',nargs='*');args=p.parse_args()
    args.slides.mkdir(parents=True,exist_ok=True)
    if args.out:args.out.mkdir(parents=True,exist_ok=True)
    for key,deck in DATA.items():
        if args.only and key not in args.only:continue
        for lang in ('ru','en'):
            files=[];vtt=['WEBVTT',''];t=0
            for i,(s,dur) in enumerate(zip(deck['slides'],deck['durations'])):
                path=args.slides/f'{key}-{lang}-{i+1}.png';frame(key,i,lang).save(path);files.append(path)
                vtt.extend([f'{timecode(t)} --> {timecode(t+dur)}',s['narration'][lang],'']);t+=dur
            if not args.out:continue
            audio=args.audio/f'{key}-{lang}.m4a' if args.audio else None
            if not audio or not audio.exists():print(f'{key}-{lang}: no recorded audio, MP4 skipped');continue
            manifest=args.slides/f'{key}-{lang}.txt'
            manifest.write_text(''.join(f"file '{f.resolve()}'\nduration {dur}\n" for f,dur in zip(files,deck['durations']))+f"file '{files[-1].resolve()}'\n")
            video=args.out/f'{key}-{lang}.mp4'
            subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',str(manifest),'-i',str(audio),'-t',str(t),'-map','0:v:0','-map','1:a:0','-vf','fps=12,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','24','-c:a','aac','-b:a','64k','-movflags','+faststart',str(video)],check=True)
            (args.out/f'{key}-{lang}.vtt').write_text('\n'.join(vtt),encoding='utf8')
            print(video,video.stat().st_size)
if __name__=='__main__':main()
