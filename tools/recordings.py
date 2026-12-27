"""Prepare the private offline game bank from the Cabin Racer listening library.

Usage: python3 tools/recordings.py /path/to/cabin-racer-audio [--picks cabin-racer-picks.json]
Requires ffmpeg and numpy. Only the resulting assets/recordings.json is needed to pack.
"""
import argparse
import base64
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import numpy as np

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("library", type=Path)
parser.add_argument("--picks", type=Path, help="Listening room export")
parser.add_argument("--output", type=Path, default=root / "assets/recordings.json")
args = parser.parse_args()
library = args.library
data = json.loads((library / 'library.json').read_text())
choices = {c['key']: c['options'] for c in data['cues']}
# Key -> (listening room cue, rank, offset within choice, length). Short actions
# must not play a whole walking or fishing sequence on each input.
actions = {k:(k,1,0,None) for k in """
count go boost warning smash rebuild land pickup trick lap bump door click whoosh brick roar snort
start stop mount dismount lights close ignite damp apart build bite boot gold jump charged last reset avalanche debris dig spray horn focus pause resume branch ice.land brake ice.brake
""".split()}
actions.update({
    'overdrive':('overdrive',2,.1,2.15), 'wreck':('wreck',1,0,1.6),
    'finish':('finish',1,0,3.2), 'toss':('toss',1,0,None), 'splat':('splat',1,0,None),
    'gate':('gate',1,0,None), 'cast':('cast',2,0,.84), 'pet':('pet',1,0,1.62),
    'reel':('reel',1,0,.78), 'fish':('fish',1,0,.88), 'complete':('complete',1,0,2.45),
    'walk.snow':('walk.snow',1,1.34,.34), 'walk.wood':('walk.wood',1,2.29,.32),
    'walk.ice':('walk.ice',1,2.46,.34), 'stairs':('stairs',1,0,.38),
    'hook':('hook',1,0,None), 'record':('record',1,0,2.7), 'takedown':('takedown',2,0,1.3)
})
loops = {
    'motorIdle':('idle',1,1,4.2), 'motorLow':('crawl',1,.2,3.7),
    'motorCruise':('cruise',1,0,3.9), 'motorFast':('fast',1,1,5.2),
    'tread':('track',1,0,5.8), 'powder':('snow',1,1,6.3), 'ice':('ice',1,0,4.95),
    'drift':('drift',2,0,3.3), 'wind':('air',1,0,7.8), 'rival':('fast',3,0,2.96),
    'lake':('lake',1,0,13), 'forest':('forest',1,0,12), 'ridge':('ridge',2,0,11),
    'creekBed':('creek',1,0,10), 'nightBed':('night',1,0,12),
    'room':('room',1,0,8), 'flakes':('flakes',1,0,11), 'fire':('fire',1,0,10),
    'blizzard':('whiteout',1,0,12), 'groomer':('groomer',1,0,6.7)
}
# Start at the audition point in the song, then repeat a whole number of bars.
scores = {
    'menu':('menu',1,12), 'race':('race',1,20), 'ride':('ride',1,24),
    'night':('night.music',1,0), 'cabin':('cabin.music',1,12),
    'creek':('creek.race',1,16), 'timber':('timber.race',1,16),
    'sand':('sand.race',1,16), 'park':('park.race',2,16),
    'final':('last.music',1,16), 'results':('results',1,8)
}
picks = {}
for pick in json.loads(args.picks.read_text()) if args.picks else []:
    cue, rank = pick['key'], pick['rank']
    if cue in picks or cue not in choices or rank not in (1,2,3) or choices[cue][rank-1]['id'] != pick['id']:
        raise ValueError(f'Invalid or outdated pick for {cue}')
    picks[cue] = rank
unmapped = picks.keys() - {v[0] for v in (actions | loops | scores).values()}
if unmapped:
    print('Library only, no game event assigned:', ', '.join(sorted(unmapped)))
audio, credits = {}, {}
rate = 32000
def encode(name, cue, rank, offset, seconds, *, repeat=False, bars=None):
    requested = picks.get(cue, rank)
    if requested != rank:
        seconds = seconds or choices[cue][rank-1]['length']
        offset, rank = 0, requested
        seconds = min(seconds, choices[cue][rank-1]['length'] * (.86 if repeat else 1))
    opt = choices[cue][rank-1]
    track = data['assets'][opt['id']]
    music = bars is not None
    if not music and track['credit'].startswith('Hold'):
        raise ValueError('Unconfirmed sound effect ' + track['title'])
    if music:
        bpm = float(track['tags']['TBPM'])
        seconds = bars * 240 / bpm if bars and bpm else 27
        available = track['seconds'] - opt['start'] - .5
        if available < seconds:
            seconds = (int(available * bpm / 240) * 240 / bpm) if bpm else available
        if seconds < 4:
            raise ValueError('Insufficient music at selected offset for ' + name)
    elif seconds is None:
        seconds = opt['length'] - offset
    start = opt['start'] + offset
    channels = 2 if music else 1
    overlap = min(.34, seconds*.12) if repeat else 0
    ff = ['ffmpeg','-nostdin','-v','error','-xerror']
    pcm = subprocess.check_output(ff + ['-ss',str(start),'-i',library/track['file'],'-t',str(seconds+overlap),
        '-vn','-ac',str(channels),'-ar',str(rate),'-f','f32le','-'])
    x = np.frombuffer(pcm, dtype='<f4').reshape(-1,channels).copy()
    assert len(x) >= rate*(seconds+overlap-.08), name
    x -= x.mean(axis=0)
    if repeat:
        # Blend the tail back into the beginning without shortening the musical period.
        end = round(seconds*rate)
        n = len(x)-end
        assert n > 1, name
        phase = np.linspace(0,np.pi/2,n)[:,None]
        x[:n] = x[:n]*np.sin(phase) + x[end:]*np.cos(phase)
        x = x[:end]
    else:
        # Remove leading dead air before button and collision transients.
        envelope = np.abs(x[:,0])
        onset = np.argmax(envelope > envelope.max()*.065)
        x = x[max(0,onset-int(.012*rate)):]
        n = min(len(x)//4, int(.038*rate))
        x[-n:] *= np.linspace(1,0,n)[:,None]
        x[:32] *= np.linspace(0,1,32)[:,None]
    rms = np.sqrt(np.mean(x*x))
    assert np.isfinite(rms) and rms > 1e-7, name
    x *= min((.12 if music else .10)/rms, .69/np.abs(x).max())
    with TemporaryDirectory() as scratch:
        temp = Path(scratch) / 'clip.mp3'
        subprocess.run(ff+['-f','f32le','-ar',str(rate),'-ac',str(channels),'-i','-',
        '-c:a','libmp3lame','-b:a','80k' if music else '56k','-y',temp], input=x.tobytes(),check=True)
        audio[name] = base64.b64encode(temp.read_bytes()).decode()
    credits[name] = {k:track[k] for k in ('title','artist','credit','url','license')}
    if music: credits[name]['credit'] = 'Epidemic Sound'
    credits[name].update(source=opt['id'], cue=cue, rank=rank, start=start, duration=len(x)/rate)
for key, choice in actions.items(): encode(key,*choice)
for key, choice in loops.items(): encode(key,*choice,repeat=True)
for key, (cue,rank,bars) in scores.items(): encode(key,cue,rank,0,None,repeat=True,bars=bars)
out = args.output
out.write_text(json.dumps(dict(audio=audio,credits=credits),separators=(',',':'),ensure_ascii=False))
print(len(actions),'actions,',len(loops),'continuous sounds,',len(scores),'music loops,',out.stat().st_size,'packed bytes')
