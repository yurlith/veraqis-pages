#!/usr/bin/env python3
"""Fail closed on missing language tracks, invalid durations, missing captions/posters, silent slides."""
from pathlib import Path
import json, subprocess, wave, math, tempfile, array
P=Path(__file__).resolve().parent
decks=json.loads((P/'decks.json').read_text()); media=json.loads((P/'media.json').read_text())
def check(ok,info):
    if not ok:raise AssertionError(info)
def probe(f):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)]))
summary=[]
for k,d in decks.items():
    check(set(media[k])=={'ru','en'},k)
    total=sum(d['durations']);check(len(d['durations'])==len(d['slides']),k)
    for lang in ('ru','en'):
        durations=d.get('timings',{}).get(lang,d['durations'])
        check(len(durations)==len(d['slides']) and all(isinstance(v,int) and v>0 for v in durations),(k,lang,'timings'))
        total=sum(durations)
        f=P/'media'/f'{k}-{lang}.mp4'; p=probe(f)
        v=next((x for x in p['streams'] if x['codec_type']=='video'),None)
        a=next((x for x in p['streams'] if x['codec_type']=='audio'),None)
        check(v and a,(k,lang,'track'))
        check(v['width']==1080 and v['height']==1080,(k,lang,'resolution'))
        check(abs(float(v['duration'])-total)<.3 and abs(float(a['duration'])-total)<.3,(k,lang,'length',v['duration'],a['duration'],total))
        check(media[k][lang]['seconds']==total and media[k][lang]['slides']==len(d['slides']),(k,lang,'manifest'))
        check(a['codec_name']=='aac' and v['codec_name']=='h264',(k,lang,'codec'))
        vtt=f.with_suffix('.vtt').read_text()
        check(vtt.startswith('WEBVTT\n') and vtt.count('-->')==len(d['slides']),(k,lang,'captions'))
        check(all(s['narration'][lang] in vtt for s in d['slides']),(k,lang,'transcript'))
        check(f.with_suffix('.jpg').stat().st_size>1000,(k,lang,'poster'))
        raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(f),'-map','0:a:0','-ac','1','-ar','8000','-f','s16le','-'])
        vals=array.array('h');vals.frombytes(raw)
        t=0; ratios=[]
        for dt in durations:
            stamp=lambda t:f'{t//3600:02}:{t//60%60:02}:{t%60:02}.000'
            check(stamp(t)+' --> '+stamp(t+dt) in vtt,(k,lang,'caption time',t))
            seg=vals[t*8000:(t+dt)*8000];t+=dt
            # 0.5 second RMS windows. Validate presence of audible energy, not speech accuracy.
            active=0
            for i in range(0,len(seg),4000):
                win=seg[i:i+4000];rms=math.sqrt(sum(x*x for x in win)/len(win)) if win else 0
                active+=rms>100
            ratio=active/(dt*2);ratios.append(ratio)
            check(ratio>=.28,(k,lang,'insufficient audio',ratio))
        summary.append((k,lang,total,round(min(ratios),2)))
print('Media passed:',len(summary),'MP4s;',sum(x[2] for x in summary),'seconds;',sum(len(x['slides']) for x in decks.values()),'slide pairs.')
print('Minimum active audio window ratio:',min(x[3] for x in summary))
print('This test cannot verify pronunciation. Independent language signoff pending.')
