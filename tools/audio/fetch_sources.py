"""Free field recordings used by render_sfx.py, with licences. No account needed for any of them.
  python tools/audio/fetch_sources.py [dir]      download everything missing into dir (default: $TMPDIR/sv-audio-sources)
"""
import os, subprocess, sys, tempfile
DIR = os.environ.get('SV_SOURCES') or os.path.join(tempfile.gettempdir(), 'sv-audio-sources')
PD, CC0, BY = 'Public Domain Mark 1.0', 'CC0 1.0', 'CC BY 4.0'
IA, IN = 'https://archive.org/details/', 'https://www.inaturalist.org/observations/'
S, F = 'https://static.inaturalist.org/sounds/', 'https://archive.org/download/'
# key: (file, url, title, author, licence, page, used for)
SOURCES = {
    'docks': ('aporee_16465_19085.mp3', None, 'Venice, water and boats', 'Carlos Santos (radio aporee)', PD, IA + 'aporee_16465_19085', 'water.m4a (texture layer)'),
    'trattoria': ('aporee_30200_34766.mp3', F + 'aporee_30200_34766/venuovasperanza.mp3', 'Castello, Venezia: trattoria alla nuova speranza', 'florian neuner (radio aporee)', PD, IA + 'aporee_30200_34766', 'murmur.m4a'),
    'campo': ('aporee_30203_34769.wav', None, 'Campo S. Polo, Venezia', 'florian neuner (radio aporee)', PD, IA + 'aporee_30203_34769', 'murmur.m4a (open-air layer)'),
    'rain': ('aporee_14200_16532.wav', None, 'Venice, piogga regen rain (San Michele cloister)', 'shryber (radio aporee)', PD, IA + 'aporee_14200_16532', 'rain.m4a'),
    'noonbells': ('aporee_14197_16529.mp3', None, 'Venice, campane di mezzogiorno a Dorsoduro (bells at noon)', 'shryber (radio aporee)', PD, IA + 'aporee_14197_16529', 'peal.m4a'),
    'vaporetto': ('aporee_22718_26371.mp3', None, 'Venise, on board the vaporetto', 'Nicolas Germain (radio aporee)', PD, IA + 'aporee_22718_26371', 'vaporetto.m4a (engine texture)'),
    'gullA': ('inat_132104.m4a', S + '132104.m4a', 'Yellow-legged gull, Piombino, Italy', 'Andra Waagmeester (iNaturalist)', CC0, IN + '55472469', 'gull3.m4a'),
    'gullB': ('inat_1126155.m4a', S + '1126155.m4a', 'Yellow-legged gull, Pula, Croatia', 'ahabo (iNaturalist)', CC0, IN + '228176428', 'gull1.m4a, gull2.m4a, gull4.m4a'),
    'swift1': ('swift_1013012.wav', S + '1013012.wav', 'Common swift, Amou, France', 'Florent (iNaturalist)', CC0, IN + '212962701', 'birds.m4a'),
    'swift2': ('swift_749679.wav', S + '749679.wav', 'Common swift, Amou, France', 'Florent (iNaturalist)', CC0, IN + '169151159', 'birds.m4a'),
    'swift3': ('swift_969849.wav', S + '969849.wav', 'Common swift, Bergamo, Italy', 'Margherita Ferraiuolo (iNaturalist)', CC0, IN + '207544733', 'birds.m4a'),
    'swift4': ('swift_1403145.wav', S + '1403145.wav', 'Common swift, Albacete, Spain', 'Mateo Sanchez (iNaturalist)', CC0, IN + '273726807', 'birds.m4a'),
    'sparrow': ('inat_380466.mp3', S + '380466.mp3', 'Italian sparrow, Torre Boldone, Italy', 'Margherita Ferraiuolo (iNaturalist)', CC0, IN + '109747932', 'birds.m4a'),
    'cricket': ('inat_1068422.mp3', S + '1068422.mp3', 'Field cricket, Croatia', 'Marino Linić (iNaturalist)', CC0, IN + '219272343', 'crickets.m4a'),
    'treecricket': ('cricket_1634550.wav', S + '1634550.wav', 'Tree cricket, Carbonia-Iglesias, Sardinia', 'Jason Crebassa (iNaturalist)', CC0, IN + '313516963', 'crickets.m4a'),
}

def path(key, d=None): return os.path.join(d or DIR, SOURCES[key][0])

def ia_url(ident, ext):
    import json
    j = json.loads(subprocess.run(['curl', '-sL', '--retry', '4', f'https://archive.org/metadata/{ident}'], capture_output=True, text=True).stdout, strict=False)
    return F + ident + '/' + __import__('urllib.parse', fromlist=['quote']).quote(next(f['name'] for f in j['files'] if f['name'].lower().endswith(ext)))

if __name__ == '__main__':
    d = sys.argv[1] if len(sys.argv) > 1 else DIR; os.makedirs(d, exist_ok=True)
    for k, (f, u, *_r) in SOURCES.items():
        p = os.path.join(d, f)
        if os.path.exists(p) and os.path.getsize(p) > 10000: print('have', f); continue
        r = subprocess.run(['curl', '-sfL', '--retry', '5', '-A', 'Mozilla/5.0 SailThroughVeniceAudio', '-o', p, u or ia_url(f.rsplit('.', 1)[0], '.' + f.rsplit('.', 1)[1])]); print('ok' if r.returncode == 0 else 'FAILED', f)
