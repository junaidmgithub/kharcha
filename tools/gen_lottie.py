#!/usr/bin/env python3
"""Generates the bundled Lottie exercise animations (stick figure rig, FK/IK) into src/assets/anim.

  python3 tools/gen_lottie.py            # writes JSON
  python3 tools/gen_lottie.py --preview  # also writes tools/preview.png (needs Pillow)

Each animation is a list of key poses that loops back to the first. Variants add a prop
(dumbbell / barbell) drawn at the hands. Angles are degrees from "straight down", positive toward +x.
"""
import json, math, os, sys

OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'anim')
GROUND = 172
L_T, L1, L2, A1, A2, HEAD = 46, 34, 34, 24, 24, 14
FR = 30
COL_NEAR, COL_FAR, COL_HEAD, COL_PROP, COL_FLOOR, COL_BENCH = '#E2E8F0', '#64748B', '#34D399', '#F59E0B', '#334155', '#475569'


def sc(a, l):
    r = math.radians(a)
    return (l * math.sin(r), l * math.cos(r))


def add(p, q): return (p[0] + q[0], p[1] + q[1])


def ik(root, target, l1, l2, bend):
    dx, dy = target[0] - root[0], target[1] - root[1]
    d = max(abs(l1 - l2) + 0.5, min(l1 + l2 - 0.5, math.hypot(dx, dy)))
    phi = math.atan2(dy, dx)
    a = math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    th = phi + bend * a
    elbow = (root[0] + l1 * math.cos(th), root[1] + l1 * math.sin(th))
    # if target is out of reach the end stops at max reach along the same direction
    end = (root[0] + d * math.cos(phi), root[1] + d * math.sin(phi)) if math.hypot(dx, dy) > l1 + l2 - 0.5 else target
    return elbow, end


def limb(root, spec, l1, l2, neck=None, hip=None, t=0):
    k = spec[0]
    if k == 'fk':
        p1 = add(root, sc(spec[1], l1)); return [root, p1, add(p1, sc(spec[2], l2))]
    if k == 'ik':
        e, end = ik(root, (spec[1], spec[2]), l1, l2, spec[3]); return [root, e, end]
    if k == 'hold':
        tg = (neck[0] + spec[1], neck[1] + spec[2]); e, end = ik(root, tg, l1, l2, spec[3]); return [root, e, end]
    if k == 'holdT':
        u = (math.sin(math.radians(t)), -math.cos(math.radians(t))); v = (math.cos(math.radians(t)), math.sin(math.radians(t)))
        tg = (neck[0] + spec[1] * u[0] + spec[2] * v[0], neck[1] + spec[1] * u[1] + spec[2] * v[1])
        e, end = ik(root, tg, l1, l2, spec[3]); return [root, e, end]
    raise ValueError(k)


def solve(p):
    t = p.get('t', 0)
    u = (math.sin(math.radians(t)), -math.cos(math.radians(t)))
    if 'neck' in p:
        neck = p['neck']; hip = (neck[0] - L_T * u[0], neck[1] - L_T * u[1])
    elif 'plant' in p:
        leg, fx = p['plant']; sp = p['leg' + leg]; assert sp[0] == 'fk'
        a, b = sp[1], sp[2]
        hip = (fx - (L1 * math.sin(math.radians(a)) + L2 * math.sin(math.radians(b))), GROUND - (L1 * math.cos(math.radians(a)) + L2 * math.cos(math.radians(b))))
        neck = (hip[0] + L_T * u[0], hip[1] + L_T * u[1])
    else:
        hip = p['hip']; neck = (hip[0] + L_T * u[0], hip[1] + L_T * u[1])
    head = (neck[0] + HEAD * u[0], neck[1] + HEAD * u[1])
    S = dict(hip=hip, neck=neck, head=head)
    S['torso'] = [hip, neck]
    S['legA'] = limb(hip, p['legA'], L1, L2, neck, hip, t); S['legB'] = limb(hip, p['legB'], L1, L2, neck, hip, t)
    S['armA'] = limb(neck, p['armA'], A1, A2, neck, hip, t); S['armB'] = limb(neck, p['armB'], A1, A2, neck, hip, t)
    S['hands'] = [S['armA'][2], S['armB'][2]]
    return S


def solve_front(p):
    hip = (100, p['hy']); neck = (100, hip[1] - L_T); head = (100, neck[1] - HEAD)
    def pair(root, ang, l1, l2, dx):
        r = (root[0] + dx, root[1]); a = ang
        p1 = add(r, sc(a, l1)); return [r, p1, add(p1, sc(a, l2))]
    S = dict(hip=hip, neck=neck, head=head, torso=[hip, neck])
    S['legA'] = pair(hip, p['leg'], L1, L2, 5); S['legB'] = pair(hip, -p['leg'], L1, L2, -5)
    S['armA'] = pair((100, neck[1] + 4), p['arm'], A1, A2, 8); S['armB'] = pair((100, neck[1] + 4), -p['arm'], A1, A2, -8)
    S['hands'] = [S['armA'][2], S['armB'][2]]
    return S


def lerp(a, b, f):
    if isinstance(a, (int, float)): return a + (b - a) * f
    if isinstance(a, (tuple, list)):
        if a and isinstance(a[0], str):          # limb spec: keep tag/bend, interpolate numbers
            assert a[0] == b[0], (a, b)
            out = [a[0]]
            for x, y in zip(a[1:], b[1:]):
                out.append(x + (y - x) * f)
            if a[0] in ('ik', 'hold', 'holdT'): out[-1] = a[-1]  # bend sign is not interpolated
            return tuple(out)
        return tuple(lerp(x, y, f) for x, y in zip(a, b))
    return a


def blend(p, q, f):
    out = {}
    for k in p:
        out[k] = lerp(p[k], q[k], f) if k in q else p[k]
    return out


def ease(f): return f * f * (3 - 2 * f)


# ------------------------------------------------------------------ animations
def pose(**kw): return kw


ANIMS = {}
FRONT = {'jumping_jack'}
BENCH = {'bench_press'}

STAND = dict(t=0, legA=('fk', 0, 0), legB=('fk', 0, 0))

ANIMS['squat'] = dict(seg=34, poses=[
    pose(t=4, plant=('A', 100), legA=('fk', 0, 0), legB=('fk', 0, 0), armA=('fk', 25, 30), armB=('fk', 25, 30)),
    pose(t=42, plant=('A', 100), legA=('fk', 95, -8), legB=('fk', 95, -8), armA=('fk', 85, 88), armB=('fk', 85, 88)),
])
ANIMS['push_up'] = dict(seg=30, poses=[
    pose(t=66, neck=(135, 124), legA=('fk', -66, -66), legB=('fk', -66, -66), armA=('ik', 135, GROUND, 1), armB=('ik', 135, GROUND, 1)),
    pose(t=80, neck=(143, 148), legA=('fk', -80, -80), legB=('fk', -80, -80), armA=('ik', 135, GROUND, 1), armB=('ik', 135, GROUND, 1)),
])
ANIMS['plank'] = dict(seg=40, poses=[
    pose(t=75, neck=(122, 142), legA=('fk', -75, -75), legB=('fk', -75, -75), armA=('ik', 148, 170, 1), armB=('ik', 148, 170, 1)),
    pose(t=73, neck=(122, 140), legA=('fk', -73, -73), legB=('fk', -73, -73), armA=('ik', 148, 170, 1), armB=('ik', 148, 170, 1)),
])
_mc_arms = dict(armA=('ik', 135, GROUND, 1), armB=('ik', 135, GROUND, 1))
ANIMS['mountain_climber'] = dict(seg=14, poses=[
    pose(t=66, neck=(135, 124), legA=('ik', 32, 168, -1), legB=('ik', 114, 162, -1), **_mc_arms),
    pose(t=66, neck=(135, 124), legA=('ik', 114, 162, -1), legB=('ik', 32, 168, -1), **_mc_arms),
])
ANIMS['high_knees'] = dict(seg=10, poses=[
    pose(t=4, hip=(100, 104), legA=('fk', 0, 0), legB=('fk', 88, -2), armA=('fk', -45, -10), armB=('fk', 50, 105)),
    pose(t=4, hip=(100, 104), legA=('fk', 88, -2), legB=('fk', 0, 0), armA=('fk', 50, 105), armB=('fk', -45, -10)),
])
ANIMS['lunge'] = dict(seg=36, poses=[
    pose(t=2, plant=('A', 100), legA=('fk', 0, 0), legB=('fk', 0, 0), armA=('fk', 8, 8), armB=('fk', 8, 8)),
    pose(t=4, plant=('A', 128), legA=('fk', 85, 0), legB=('fk', -10, -100), armA=('fk', 8, 8), armB=('fk', 8, 8)),
])
ANIMS['jumping_jack'] = dict(seg=12, poses=[
    pose(hy=104, leg=3, arm=8),
    pose(hy=96, leg=24, arm=158),
])
_sup_legs = dict(legA=('ik', 160, 170, -1), legB=('ik', 160, 170, -1))
ANIMS['crunch'] = dict(seg=26, poses=[
    pose(t=-90, hip=(115, 164), armA=('holdT', 12, 4, -1), armB=('holdT', 12, 4, -1), **_sup_legs),
    pose(t=-48, hip=(115, 164), armA=('holdT', 12, 4, -1), armB=('holdT', 12, 4, -1), **_sup_legs),
])
ANIMS['glute_bridge'] = dict(seg=30, poses=[
    pose(t=-90, neck=(62, 164), armA=('fk', 90, 90), armB=('fk', 90, 90), legA=('ik', 150, 170, -1), legB=('ik', 150, 170, -1)),
    pose(t=-127, neck=(62, 164), armA=('fk', 90, 90), armB=('fk', 90, 90), legA=('ik', 150, 170, -1), legB=('ik', 150, 170, -1)),
])
ANIMS['shoulder_press'] = dict(seg=30, poses=[
    pose(t=0, plant=('A', 100), legA=('fk', 0, 0), legB=('fk', 0, 0), armA=('fk', 28, 178), armB=('fk', 28, 178)),
    pose(t=0, plant=('A', 100), legA=('fk', 0, 0), legB=('fk', 0, 0), armA=('fk', 172, 178), armB=('fk', 172, 178)),
])
ANIMS['curl'] = dict(seg=30, poses=[
    pose(t=0, plant=('A', 100), legA=('fk', 0, 0), legB=('fk', 0, 0), armA=('fk', 6, 8), armB=('fk', 6, 8)),
    pose(t=0, plant=('A', 100), legA=('fk', 0, 0), legB=('fk', 0, 0), armA=('fk', 6, 152), armB=('fk', 6, 152)),
])
ANIMS['row'] = dict(seg=28, poses=[
    pose(t=70, plant=('A', 95), legA=('fk', 25, -15), legB=('fk', 25, -15), armA=('fk', 0, 0), armB=('fk', 0, 0)),
    pose(t=70, plant=('A', 95), legA=('fk', 25, -15), legB=('fk', 25, -15), armA=('fk', -100, 0), armB=('fk', -100, 0)),
])
ANIMS['hinge'] = dict(seg=36, poses=[
    pose(t=3, plant=('A', 95), legA=('fk', 0, 0), legB=('fk', 0, 0), armA=('fk', 4, 4), armB=('fk', 4, 4)),
    pose(t=70, plant=('A', 95), legA=('fk', 20, -12), legB=('fk', 20, -12), armA=('fk', 0, 0), armB=('fk', 0, 0)),
])
_bp = dict(t=-90, hip=(118, 152), legA=('ik', 158, 170, -1), legB=('ik', 158, 170, -1))
ANIMS['bench_press'] = dict(seg=30, poses=[
    pose(armA=('fk', 112, 180), armB=('fk', 112, 180), **_bp),
    pose(armA=('fk', 180, 180), armB=('fk', 180, 180), **_bp),
])

# (anim, prop) variants -> file name. Props: dumbbell / barbell. Overrides adjust arms for the prop.
GOBLET = {'armA': ('hold', 15, 14, 1), 'armB': ('hold', 15, 14, 1)}
BACKBAR = {'armA': ('hold', 3, 2, 1), 'armB': ('hold', 3, 2, 1)}
VARIANTS = [
    ('squat', None, None), ('squat', 'dumbbell', GOBLET), ('squat', 'barbell', BACKBAR),
    ('push_up', None, None), ('plank', None, None), ('mountain_climber', None, None), ('high_knees', None, None),
    ('lunge', None, None), ('lunge', 'dumbbell', None), ('jumping_jack', None, None), ('crunch', None, None),
    ('glute_bridge', None, None), ('shoulder_press', 'dumbbell', None), ('shoulder_press', 'barbell', None),
    ('curl', 'dumbbell', None), ('row', 'dumbbell', None), ('row', 'barbell', None), ('hinge', 'dumbbell', None),
    ('hinge', 'barbell', None), ('bench_press', 'dumbbell', None), ('bench_press', 'barbell', None),
]


def frames_for(name, override):
    spec = ANIMS[name]; P = [dict(p) for p in spec['poses']]
    if override:
        for p in P: p.update(override)
    n, seg = len(P), spec['seg']
    out = []
    for i in range(n):
        a, b = P[i], P[(i + 1) % n]
        for s in range(seg):
            f = ease(s / seg)
            out.append(blend(a, b, f))
    return out, seg * n


# ------------------------------------------------------------------ lottie writing
def hexc(h): return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)] + [1]


def kf_list(times, values, shape=False):
    out = []
    for i, t in enumerate(times):
        k = {'t': t, 's': values[i]}
        if i < len(times) - 1:
            k['e'] = values[i + 1]; k['i'] = {'x': 1, 'y': 1}; k['o'] = {'x': 0, 'y': 0}
        out.append(k)
    return out


def shape_val(pts):
    n = len(pts)
    return [{'i': [[0, 0]] * n, 'o': [[0, 0]] * n, 'v': [[round(x, 2), round(y, 2)] for x, y in pts], 'c': False}]


TR = lambda: {'ty': 'tr', 'p': {'a': 0, 'k': [0, 0]}, 'a': {'a': 0, 'k': [0, 0]}, 's': {'a': 0, 'k': [100, 100]}, 'r': {'a': 0, 'k': 0}, 'o': {'a': 0, 'k': 100}, 'sk': {'a': 0, 'k': 0}, 'sa': {'a': 0, 'k': 0}}


def stroke(col, w, op=100):
    return {'ty': 'st', 'c': {'a': 0, 'k': hexc(col)}, 'o': {'a': 0, 'k': op}, 'w': {'a': 0, 'k': w}, 'lc': 2, 'lj': 2, 'bm': 0}


def group_path(name, times, polylines, col, w):
    return {'ty': 'gr', 'nm': name, 'it': [
        {'ty': 'sh', 'nm': 'path', 'ks': {'a': 1, 'k': kf_list(times, [shape_val(pl)[0:1] and shape_val(pl) for pl in polylines])}},
        stroke(col, w), TR()]}


def static_line(name, pts, col, w):
    return {'ty': 'gr', 'nm': name, 'it': [{'ty': 'sh', 'ks': {'a': 0, 'k': shape_val(pts)[0]}}, stroke(col, w), TR()]}


def group_circle(name, times, centers, size, col, ring=False, op=100):
    it = [{'ty': 'el', 'nm': 'c', 'd': 1, 's': {'a': 0, 'k': [size, size]},
           'p': {'a': 1, 'k': kf_list(times, [[round(c[0], 2), round(c[1], 2)] for c in centers])}}]
    if ring: it.append(stroke(col, 5))
    else: it.append({'ty': 'fl', 'c': {'a': 0, 'k': hexc(col)}, 'o': {'a': 0, 'k': op}, 'r': 1, 'bm': 0})
    it.append(TR())
    return {'ty': 'gr', 'nm': name, 'it': it}


def build(name, prop, override, step=3):
    front = name in FRONT
    fr, total = frames_for(name, override)
    solved = [(solve_front if front else solve)(f) for f in fr]
    idx = list(range(0, total, step)) + [total]
    pick = lambda i: solved[i % total]
    times = idx
    series = lambda key: [pick(i)[key] for i in idx]
    shapes = []
    if name in BENCH: shapes.append(static_line('bench', [(52, 160), (152, 160)], COL_BENCH, 7))
    shapes.append(static_line('floor', [(12, GROUND + 4), (188, GROUND + 4)], COL_FLOOR, 3))
    # far limbs first, then torso, near limbs, head, props
    for nm, col, w in (('legB', COL_FAR, 7), ('armB', COL_FAR, 7)):
        shapes.append(group_path(nm, times, series(nm), col, w))
    shapes.append(group_path('torso', times, series('torso'), COL_NEAR, 9))
    for nm in ('legA', 'armA'):
        shapes.append(group_path(nm, times, series(nm), COL_NEAR, 7))
    shapes.append(group_circle('head', times, series('head'), 20, COL_HEAD, ring=True))
    if prop:
        size = 13 if prop == 'dumbbell' else 20
        for h in (0, 1):
            shapes.append(group_circle('prop%d' % h, times, [pick(i)['hands'][h] for i in idx], size, COL_PROP, op=100 if h == 0 else 70))
    layer = {'ddd': 0, 'ind': 1, 'ty': 4, 'nm': name, 'sr': 1, 'ks': {
        'o': {'a': 0, 'k': 100}, 'r': {'a': 0, 'k': 0}, 'p': {'a': 0, 'k': [0, 0, 0]}, 'a': {'a': 0, 'k': [0, 0, 0]}, 's': {'a': 0, 'k': [100, 100, 100]}},
        'ao': 0, 'shapes': list(reversed(shapes)) if False else shapes, 'ip': 0, 'op': total, 'st': 0, 'bm': 0}
    return {'v': '5.7.0', 'fr': FR, 'ip': 0, 'op': total, 'w': 200, 'h': 200, 'nm': name + (('__' + prop) if prop else ''),
            'ddd': 0, 'assets': [], 'layers': [layer]}, solved, total


def filename(name, prop): return name + (('__' + prop) if prop else '')


def main():
    os.makedirs(OUT, exist_ok=True)
    sheets = []
    for name, prop, ov in VARIANTS:
        data, solved, total = build(name, prop, ov)
        with open(os.path.join(OUT, filename(name, prop) + '.json'), 'w') as f:
            json.dump(data, f, separators=(',', ':'))
        sheets.append((filename(name, prop), name in FRONT, prop, [solved[0], solved[total // 2 if False else len(solved) // 2]], solved))
    print('wrote', len(VARIANTS), 'animations to', os.path.abspath(OUT))
    if '--preview' in sys.argv:
        from PIL import Image, ImageDraw
        cols = 6; cell = 200
        rows = math.ceil(len(sheets) * 2 / cols)
        im = Image.new('RGB', (cols * cell, rows * cell + 0), (15, 23, 42)); d = ImageDraw.Draw(im)
        for n, (fname, front, prop, two, solved) in enumerate(sheets):
            for k, S in enumerate(two):
                ox, oy = ((n * 2 + k) % cols) * cell, ((n * 2 + k) // cols) * cell
                d.line([(ox + 12, oy + GROUND + 4), (ox + 188, oy + GROUND + 4)], fill=(51, 65, 85), width=3)
                if fname.startswith('bench_press'): d.line([(ox + 52, oy + 160), (ox + 152, oy + 160)], fill=(71, 85, 105), width=7)
                def pl(pts, col, w): d.line([(ox + x, oy + y) for x, y in pts], fill=col, width=w, joint='curve')
                pl(S['legB'], (100, 116, 139), 7); pl(S['armB'], (100, 116, 139), 7); pl(S['torso'], (226, 232, 240), 9)
                pl(S['legA'], (226, 232, 240), 7); pl(S['armA'], (226, 232, 240), 7)
                hx, hy = S['head']; d.ellipse([ox + hx - 10, oy + hy - 10, ox + hx + 10, oy + hy + 10], outline=(52, 211, 153), width=4)
                if prop:
                    r = 6 if prop == 'dumbbell' else 10
                    for hh in S['hands']: d.ellipse([ox + hh[0] - r, oy + hh[1] - r, ox + hh[0] + r, oy + hh[1] + r], fill=(245, 158, 11))
                d.text((ox + 6, oy + 4), fname + ('  A' if k == 0 else '  B'), fill=(148, 163, 184))
        p = os.path.join(os.path.dirname(__file__), 'preview.png'); im.save(p); print('preview', p)


if __name__ == '__main__':
    main()
