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
    if typ=='part-ntc' and not i:labels=[]
    if typ=='part-fixed':
        if i:circuit(d,v='6 V',r='300 Ω')
        else:
            for y,r,a,w in [(340,'100 Ω','60 mA',420),(485,'300 Ω','20 mA',140)]:
                resistor(d,255,y,150,r);arrow(d,(400,y),(400+w,y));label(d,a,870,y-44,32,GOLD)
    elif typ=='part-tolerance':
        line(d,[(200,425),(880,425)],MINT,13)
        for x,t in zip((200,540,880),labels):
            line(d,[(x,395),(x,455)],GOLD);label(d,t,x,350,38)
        for x,v in [(370,'−5 %'),(710,'+5 %')]:label(d,v,x,508,34,MINT)
    elif typ=='part-pot':
        line(d,[(170,390),(910,390)]);resistor(d,305,390,190,'250 Ω');resistor(d,710,390,310,'750 Ω')
        disc(d,450,390,12,MINT);line(d,[(450,390),(450,500),(575,500)],MINT)
        label(d,'1.5 V',650,500,35,MINT);label(d,'0 V',170,325,30,GOLD);label(d,'6 V',910,325,30,GOLD)
    elif typ=='part-ntc' and i:
        for x,t,v,h in [(320,'25 °C','0.6 mA',96),(760,'40 °C','1.132 mA',181)]:
            box(d,x-85,506-h,170,h,MINT if x==320 else ORANGE)
            label(d,v,x,506-h-34,31);label(d,t,x,542,31,GOLD)
        labels=['6 V','6 V']
    elif typ=='part-ntc':
        for x,t,v,h in [(320,'25 °C','10 kΩ',180),(760,'40 °C','5.30 kΩ',95)]:
            box(d,x-85,506-h,170,h,MINT if x==320 else ORANGE)
            label(d,v,x,506-h-34,31);label(d,t,x,542,31,GOLD)
    elif typ=='part-rated':
        if not i:circuit(d,v='6 V',r='100 Ω')
        else:
            for j,t in enumerate(labels):
                x=210+j*220;h=[30,60,120,240][j];box(d,x-65,535-h,130,h,ORANGE if j<2 else MINT)
            line(d,[(115,449),(948,449)],GOLD,5);label(d,'0.72 W',275,405,32,GOLD)
    elif typ in ('part-insulator','part-fuse'):
        diagram(d,dict(slide,diagram='fuse',labels=[]),lang,i,key) if typ=='part-fuse' else None
        for x,on in [(320,True),(760,False)]:
            if typ=='part-insulator':
                if i:switch(d,x,420,on)
                else:box(d,x-150,375,300,85,ORANGE if on else DIM);label(d,'Cu' if on else 'PVC',x,418,40,NAVY)
            if i:label(d,'2 A' if on else '0 A',x,312,39,MINT)
    elif typ in ('part-length','part-area'):
        for j,y in enumerate([340,490]):
            length=570 if typ=='part-area' or j==0 or not i else 143
            w=[35,58][j] if typ=='part-area' else 32
            box(d,140,y-w/2,length,w,DIM if typ=='part-area' else ORANGE,None,7)
            label(d,(['0.668 V','0.420 V'] if typ=='part-area' else ['4.879 V','5.674 V'] if i else ['20 m','20 m'])[j],855,y,33,GOLD)
            if not i:arrow(d,(190 if j==0 else 645,y),(645 if j==0 else 190,y),NAVY,5)
    elif typ=='part-cells':
        for x in (300,540,780):
            battery(d,x,420,False);label(d,'1.5 V',x,525,31,GOLD)
            if x!=780:line(d,[(x+65,420),(x+175,420)])
    elif typ=='part-cellload':
        three=key=='part-cells'
        battery(d,240,420,True,'4.5 V' if three else '6 V')
        for y,b,t in [(310,355,'0.75 Ω' if three else '1 Ω'),(530,485,'6 Ω' if three else '5 Ω')]:
            line(d,[(240,b),(240,y),(425,y)]);resistor(d,540,y,180,t);line(d,[(655,y),(835,y),(835,420)])
        label(d,'r',540,365,28,GOLD);label(d,'R',540,476,28,ORANGE)
    elif typ=='part-pack':
        if not i:
            battery(d,245,420,False);battery(d,415,420,False);line(d,[(310,420),(350,420)])
        x=540 if i else 760
        for y in (355,510):
            battery(d,x,y,False);line(d,[(x-65,y),(x-150,y),(x-150,430)]);line(d,[(x+65,y),(x+150,y),(x+150,430)])
            if i:label(d,'0.24 A',270,y,31,MINT)
        if i:
            resistor(d,540,430,135,'3 Ω');line(d,[(390,430),(448,430)]);line(d,[(632,430),(690,430)])
            arrow(d,(718,430),(818,430));label(d,'0.48 A',830,386,30,GOLD)
        else:label(d,'3 V',330,520,34,GOLD);label(d,'1.5 V',760,412,26,GOLD)
    elif typ=='part-capacity':
        for j in range(4):
            x=225+210*j;box(d,x-93,330,186,150,MINT);label(d,'0.5 Ah',x,405,34,NAVY);label(d,str(j+1)+' h',x,525,30)
        label(d,'I = 0.5 A',540,284,30,GOLD)
    elif typ in ('part-fusecurve','part-delay'):
        delay=typ=='part-delay'; xmax=1.6 if delay else .85
        arrow(d,(190,540),(920,540),DIM);arrow(d,(190,540),(190,276),DIM)
        label(d,'h',143,290,32);label(d,'t (s)',946,548,26);label(d,'1',150,325,29,GOLD)
        line(d,[(190,325),(900,325)],GOLD,3)
        for tau,c in ([(.3,ORANGE),(2,MINT)] if delay else [(1,MINT)]):
            trip=tau*math.log(2);tx=190+690*trip/xmax
            line(d,[(190+(tx-190)*j/100,540-430*(1-2**(-j/100))) for j in range(101)],c)
            line(d,[(tx,325),(tx,540)],c,3);disc(d,tx,325,9,c);label(d,f'{trip:.3f}',tx,287,27,c)
        if delay:line(d,[(406,350),(406,540)],PAPER,3);label(d,'0.5',406,562,24)
    elif typ.startswith('part-meter'):
        m=typ[-1];unit={'V':'V','A':'A','O':'Ω'}[m]
        x=540;y=320
        if m=='V':
            battery(d,540,532,False)
            line(d,[(475,532),(260,532),(260,415),(415,415)])
            line(d,[(605,532),(820,532),(820,415),(665,415)])
            resistor(d,540,415,200,'6 Ω')
            for z,q,c in [(370,484,ORANGE),(710,596,DIM)]:
                line(d,[(z,415),(z,310),(q,310)],c);disc(d,z,415,9,GOLD)
            disc(d,540,310,49,NAVY,MINT,6);label(d,'V',540,310,40,MINT)
            if i:label(d,'+6 V',805,310,34,GOLD)
        if m=='A':
            battery(d,210,420,True,'6 V');line(d,[(210,355),(210,y),(484,y)]);line(d,[(596,y),(865,y),(865,525),(665,525)]);line(d,[(210,485),(210,525),(415,525)])
        if m=='O':
            line(d,[(415,525),(370,525),(370,y),(484,y)],ORANGE);line(d,[(665,525),(710,525),(710,y),(596,y)],DIM)
        if m!='V':
            resistor(d,540,525,200,'6 Ω');disc(d,x,y,55,NAVY,MINT,6);label(d,unit,x,y,42,MINT)
            if i:label(d,{'V':'+6 V','A':'1 A','O':'6 Ω'}[m],540,423,40,GOLD)
    elif typ=='metal':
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
        circuit(d,typ!='open','lamp' if key in ('battery','wiring','current','power') else 'R',v='6 V' if typ=='power' else '3 V',r='6 Ω' if typ=='power' else '3 Ω',reverse=typ=='reverse')
        if typ in ('direction','reverse'):
            arrow(d,(700,385),(380,385),MINT) if typ=='direction' else arrow(d,(380,385),(700,385),MINT)
            fitted(d,labels[0],(220,343,640,39),29,20,True,GOLD,'center');fitted(d,labels[1],(220,400,640,39),29,20,True,MINT,'center')
    elif typ=='charge':
        box(d,135,327,810,150,PANEL,MINT,20);line(d,[(540,285),(540,520)],PAPER,5)
        for x in (240,400,600):disc(d,x,400,31,GOLD);label(d,'+',x,400,40,NAVY)
        arrow(d,(300,510),(780,510),GOLD);label(d,'3 C',540,288,41,GOLD);label(d,'3 s',540,552,40,MINT)
    elif typ=='symbols':
        battery(d,240,420,False);resistor(d,540,420,145,'R');switch(d,820,420,False)
        label(d,'Длинная' if lang=='ru' else 'Long',162,512,24,GOLD)
        label(d,'Короткая' if lang=='ru' else 'Short',329,512,24,GOLD)
        arrow(d,(162,486),(211,460),GOLD,4);arrow(d,(329,486),(263,444),GOLD,4)
    elif typ=='junction':
        for x in (320,760):line(d,[(x-115,420),(x+115,420)]);line(d,[(x,305),(x,535)])
        disc(d,320,420,13,MINT);disc(d,760,420,12,PANEL);line(d,[(645,420),(875,420)])
    elif typ in ('voltmeter','probe'):
        # Keep probes distinct, even when they touch the same terminal.
        for x,reverse in ([(315,False),(765,True)] if i==1 else [(540,False)]):
            box(d,x-135,281,270,101,NAVY,MINT,18)
            label(d,('0 V' if i==2 else '−6 V' if reverse else '+6 V'),x,332,48,MINT)
            battery(d,x,511,False)
            for j,side in enumerate((-1,1)):
                c=ORANGE if (j==0)!=reverse else "#0a0b15"
                xx=x+side*152
                if i==2 and j==1:
                    line(d,[(x+80,381),(x+80,403),(x-95,403),(x-95,511)],PAPER,13)
                    line(d,[(x+80,381),(x+80,403),(x-95,403),(x-95,511)],c,8)
                    disc(d,x-95,511,9,c)
                else:
                    if c!=ORANGE:line(d,[(x+side*80,381),(xx,420),(xx,511),(x+side*65,511)],PAPER,13)
                    line(d,[(x+side*80,381),(xx,420),(xx,511),(x+side*65,511)],c,8)
                    disc(d,x+side*65,511,9,c)
        if i==1:arrow(d,(494,330),(586,330),GOLD)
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
        if key=='heat' and i==1:
            label(d,'I₁ = I₂',540,284,33,GOLD)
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
        line(d,rise,ORANGE,9);line(d,cool,MINT,9);line(d,[(mid,y),(mid,y-peak)],GOLD,3);label(d,'ВЫКЛ' if lang=='ru' else 'OFF',mid,282,27,GOLD)
    elif typ=='field':
        for r in (65,110,158):
            d.ellipse((540-r,420-r,540+r,420+r),outline=MINT,width=5)
            arrow(d,(540+r-6,420+24),(540+r,420-17),MINT,5)
        disc(d,540,420,32,PANEL,GOLD,5);label(d,'•',540,420,48,GOLD)
        line(d,[(540,420),(835,420)],DIM,3);disc(d,619,420,8,GOLD);disc(d,698,420,8,GOLD)
    elif typ in ('loop','loops','coil'):
        if typ=='loop':loop(d,540,420,120)
        elif typ=='loops':
            if i==3:
                for x,same in [(310,True),(770,False)]:
                    loop(d,x-91,392,69);loop(d,x+91,392,69,same)
                    label(d,'+',x,392,32,GOLD)
                    label(d,'≈ 62.8 µT' if same else '≈ 0 µT',x,526,36,MINT)
            else:
                loop(d,300,401,93);loop(d,700,401,93)
                d.ellipse((595,296,805,506),outline=ORANGE,width=6)
                label(d,'=',500,401,54,MINT)
                label(d,'1 × 1 A',300,542,32,GOLD);label(d,'2 × 0.5 A',700,542,32,GOLD)
                labels=[]
        else:
            for x in range(350,751,65):d.ellipse((x-45,325,x+45,515),outline=ORANGE,width=9)
            arrow(d,(200,420),(900,420),MINT,8)
    elif typ in ('rl','decay'):graph(d,typ=='decay')
    else:
        for j,l in enumerate(labels):
            box(d,180,280+j*90,720,76,NAVY,LILAC,16);fitted(d,l,(198,298+j*90,684,54),42,28,True,GOLD,'center')
    if typ not in ('direction','reverse','formula','part-tolerance') and labels:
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
            durations=deck.get('timings',{}).get(lang,deck['durations'])
            files=[];vtt=['WEBVTT',''];t=0
            for i,(s,dur) in enumerate(zip(deck['slides'],durations)):
                path=args.slides/f'{key}-{lang}-{i+1}.png';frame(key,i,lang).save(path);files.append(path)
                vtt.extend([f'{timecode(t)} --> {timecode(t+dur)}',s['narration'][lang],'']);t+=dur
            if not args.out:continue
            audio=args.audio/f'{key}-{lang}.m4a' if args.audio else None
            if not audio or not audio.exists():print(f'{key}-{lang}: no recorded audio, MP4 skipped');continue
            Image.open(files[0]).resize((720,720),Image.Resampling.LANCZOS).save(args.out/f'{key}-{lang}.jpg',quality=86)
            manifest=args.slides/f'{key}-{lang}.txt'
            manifest.write_text(''.join(f"file '{f.resolve()}'\nduration {dur}\n" for f,dur in zip(files,durations))+f"file '{files[-1].resolve()}'\n")
            video=args.out/f'{key}-{lang}.mp4'
            subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',str(manifest),'-i',str(audio),'-t',str(t),'-map','0:v:0','-map','1:a:0','-vf','fps=12,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','24','-c:a','aac','-b:a','64k','-movflags','+faststart',str(video)],check=True)
            (args.out/f'{key}-{lang}.vtt').write_text('\n'.join(vtt),encoding='utf8')
            print(video,video.stat().st_size)
if __name__=='__main__':main()
