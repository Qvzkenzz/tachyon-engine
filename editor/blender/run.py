# Runs one modelling script in Blender without a window and hands back a .glb file for the game.
#   blender -b --factory-startup --python run.py -- FOLDER      (the Blender on this computer)
#   python run.py FOLDER                                        (the "bpy" package, on a server)
# FOLDER has job.json: { code, from? } and maybe from.glb. It gets out.glb and result.json.
import ast, builtins, collections, functools, itertools, json, math, os, random, re, sys, traceback
import bpy, bmesh, mathutils

HERE = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv[1]
FINE = {'bpy', 'bmesh', 'mathutils', 'math', 'random', 'numpy', 'colorsys', 'itertools', 'functools', 'collections', 're', 'bpy_extras', 'string', 'json'}
# A model script has no business with files, other programs or the internet. This stops mistakes and simple tricks. It is
# not a wall: online the script also runs in a throwaway machine without internet, and on a computer the user turns it on.
NAMES = {'open', 'exec', 'eval', 'compile', '__import__', 'globals', 'locals', 'vars', 'input', 'breakpoint', 'getattr', 'setattr', 'delattr', 'memoryview'}
OPS = {'wm', 'script', 'text', 'preferences', 'extensions', 'file', 'sound', 'screen', 'export_scene', 'import_scene', 'export_mesh', 'import_mesh', 'export_anim', 'import_anim', 'import_curve', 'sequencer', 'console', 'buttons', 'cachefile', 'ptcache', 'fluid', 'image'}
PARTS = {'driver_namespace', 'handlers', 'timers', 'utils', 'libraries', 'msgbus', 'save_render', 'save_as_mainfile', 'filepath', 'filepath_raw', 'directory', 'preferences', 'as_module', 'use_module', 'from_string', 'app', 'load', 'driver_add', 'expression', 'write', 'render_filepath', 'ctypeslib', 'fromfile', 'tofile', 'save', 'savez', 'savetxt', 'loadtxt', 'genfromtxt', 'memmap', 'DataSource', 'lib', 'sys', 'os', 'modules', 'path_resolve'}


class Wrong(Exception):
    pass


def check(code):
    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        raise Wrong(f'Line {e.lineno}: {e.msg}')
    for n in ast.walk(tree):
        at, bad = getattr(n, 'lineno', 0), None
        if isinstance(n, (ast.Import, ast.ImportFrom)):
            for m in [a.name for a in n.names] if isinstance(n, ast.Import) else [n.module or '']:
                if m.split('.')[0] not in FINE:
                    bad = f'"{m}" can not be imported here. There are: {", ".join(sorted(FINE))}'
            if isinstance(n, ast.ImportFrom) and any(a.name in PARTS or a.name.startswith('_') for a in n.names):
                bad = 'that can not be imported here'
        elif isinstance(n, ast.Name) and (n.id in NAMES or n.id.startswith('__')):
            bad = f'{n.id} is switched off here'
        elif isinstance(n, ast.Attribute):
            if n.attr.startswith('__') or n.attr in PARTS:
                bad = f'".{n.attr}" is switched off here, because a model script can not use files or other programs'
            elif n.attr in OPS and isinstance(n.value, ast.Attribute) and n.value.attr == 'ops':
                bad = f'bpy.ops.{n.attr} is switched off here. The model is saved by itself at the end'
        elif isinstance(n, ast.Constant) and isinstance(n.value, str) and '__' in n.value:
            bad = 'text with "__" in it is not allowed'
        if bad:
            raise Wrong(f'Line {at}: {bad}')
    return tree


# ---------- helpers for scripts ----------
def color(c):
    if isinstance(c, str):
        h = c.lstrip('#')
        h = ''.join(x * 2 for x in h) if len(h) == 3 else h
        rgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
        return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in rgb] + [1.0]
    return (list(c) + [1.0])[:4]


def mat(name, col='#cccccc', metal=0.0, rough=0.6, glow=0.0, alpha=1.0):
    """A material that looks the same in the game. Give it to an object with paint(obj, mat(...))"""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = color(col)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Alpha'].default_value = alpha
    if glow:
        b.inputs['Emission Color'].default_value = color(col)
        b.inputs['Emission Strength'].default_value = glow
    if alpha < 1:
        m.surface_render_method = 'BLENDED'
    return m


def paint(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)
    return o


def only(*l):
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    for o in bpy.context.view_layer.objects:
        o.select_set(o in l)
    bpy.context.view_layer.objects.active = l[0] if l else None


def solid(o):
    """Turn every modifier into real shape"""
    only(o)
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object


def bevel(o, size=0.02, steps=2, angle=35):
    m = o.modifiers.new('Bevel', 'BEVEL')
    m.width, m.segments, m.limit_method, m.angle_limit = size, steps, 'ANGLE', math.radians(angle)
    m.harden_normals = True
    return smooth(o)


def smooth(o, angle=40):
    only(o)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    return o


def join(l, name=None):
    l = [solid(o) for o in l]
    only(*l)
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name or o.name
    return o


def lighter(o, triangles):
    """Fewer triangles, for phones"""
    o = solid(o)
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > triangles:
        m = o.modifiers.new('Lighter', 'DECIMATE')
        m.ratio = triangles / n
        o = solid(o)
    return o


def bake(o, size=1024, normal=True, high=None):
    """Turn node materials (noise, bricks, wood...) into pictures, because games can't use nodes. With high: also copy the
    small details of a detailed object onto this simple one"""
    size = min(2048, int(size))
    o = solid(o)
    only(o)
    if not o.data.uv_layers or high:
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.01)
        bpy.ops.object.mode_set(mode='OBJECT')
    s = bpy.context.scene
    s.render.engine, s.cycles.device, s.cycles.samples = 'CYCLES', 'CPU', 1
    s.render.bake.margin = max(4, size // 128)
    if not o.data.materials or high:
        paint(o, mat(o.name + ' base'))
    pics = {}
    for kind in ['DIFFUSE', 'ROUGHNESS'] + (['NORMAL'] if normal else []):
        i = pics[kind] = bpy.data.images.new(f'{o.name} {kind.lower()}', size, size)
        if kind != 'DIFFUSE':
            i.colorspace_settings.name = 'Non-Color'
        for m in o.data.materials:
            m.use_nodes = True
            t = m.node_tree.nodes.new('ShaderNodeTexImage')
            t.image = i
            m.node_tree.nodes.active = t
        only(o)
        more = {}
        if high:
            high.select_set(True)
            more = {'use_selected_to_active': True, 'cage_extrusion': max(o.dimensions) * 0.02}
        metals = []
        if kind == 'DIFFUSE':  # metal has no diffuse color, so it is baked as if it were not metal
            for m in {*o.data.materials, *(high.data.materials if high else [])}:
                for n in m.node_tree.nodes:
                    if n.type == 'BSDF_PRINCIPLED':
                        metals.append((n.inputs['Metallic'], n.inputs['Metallic'].default_value))
                        n.inputs['Metallic'].default_value = 0
        bpy.ops.object.bake(type=kind, **({'pass_filter': {'COLOR'}} if kind == 'DIFFUSE' else {}), **more)
        for inp, v in metals:
            inp.default_value = v
        i.pack()
    src = [n for m in (high or o).data.materials for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']
    metal = sum(n.inputs['Metallic'].default_value for n in src) / max(1, len(src))
    m = bpy.data.materials.new(o.name + ' baked')
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Metallic'].default_value = metal
    for kind, to in (('DIFFUSE', 'Base Color'), ('ROUGHNESS', 'Roughness'), ('NORMAL', 'Normal')):
        if kind not in pics:
            continue
        t = N.new('ShaderNodeTexImage')
        t.image = pics[kind]
        if kind == 'NORMAL':
            k = N.new('ShaderNodeNormalMap')
            L.new(t.outputs['Color'], k.inputs['Color'])
            L.new(k.outputs['Normal'], b.inputs['Normal'])
        else:
            L.new(t.outputs['Color'], b.inputs[to])
    for p in o.data.polygons:
        p.material_index = 0
    paint(o, m)
    if high:
        bpy.data.objects.remove(high)
    return o


def nodes_left():
    # materials whose look will be lost, because it is made of nodes
    out = set()
    for o in bpy.context.scene.objects:
        for s in o.material_slots:
            if s.material and s.material.use_nodes:
                for n in s.material.node_tree.nodes:
                    if n.type.startswith('TEX_') and n.type != 'TEX_IMAGE' and any(x.is_linked for x in n.outputs):
                        out.add(s.material.name)
    return sorted(out)


def go():
    job = json.load(open(os.path.join(HERE, 'job.json'), encoding='utf-8'))
    code, notes = job['code'], []
    tree = check(code)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if not bpy.context.scene.world:
        bpy.context.scene.world = bpy.data.worlds.new('World')
    src = os.path.join(HERE, 'from.glb')
    if os.path.exists(src):
        bpy.ops.import_scene.gltf(filepath=src)
    real = builtins.__import__
    safe = {k: v for k, v in vars(builtins).items() if k not in NAMES}

    def guarded(name, g=None, l=None, f=(), level=0):
        if name.split('.')[0] not in FINE and (g or {}).get('__name__') == 'model':
            raise ImportError(name)
        return real(name, g, l, f, level)

    safe['__import__'] = guarded
    tools = dict(mat=mat, paint=paint, bevel=bevel, smooth=smooth, join=join, lighter=lighter, bake=bake, solid=solid, only=only)
    space = {'__name__': 'model', '__builtins__': safe, 'bpy': bpy, 'bmesh': bmesh, 'mathutils': mathutils, 'math': math, 'random': random, 'Vector': mathutils.Vector, **tools}
    random.seed(1)
    try:
        exec(compile(tree, 'model', 'exec'), space)
    except Exception as e:
        lines = [f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == 'model']
        raise Wrong(f'Line {lines[-1] if lines else "?"}: {type(e).__name__}: {e}')
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    shapes = [o for o in bpy.context.scene.objects if o.type in {'MESH', 'CURVE', 'SURFACE', 'FONT', 'META'} and not o.hide_render]
    if not shapes:
        raise Wrong('The script made no shapes')
    left = nodes_left()
    if left:
        notes.append(f'{", ".join(left)}: made of nodes, which games can\'t show. Call bake(object) at the end of the script')
    bpy.context.scene.frame_set(bpy.context.scene.frame_start)
    dg = bpy.context.evaluated_depsgraph_get()
    tris = 0
    lo, hi = [1e9] * 3, [-1e9] * 3
    for o in shapes:
        e = o.evaluated_get(dg)
        m = e.to_mesh()
        if not m:
            continue
        tris += sum(len(p.vertices) - 2 for p in m.polygons)
        for v in m.vertices:
            w = e.matrix_world @ v.co
            for i in range(3):
                lo[i], hi[i] = min(lo[i], w[i]), max(hi[i], w[i])
        e.to_mesh_clear()
    if tris > 400000:
        raise Wrong(f'{tris} triangles is too many for a game. Stay under 50000. Use fewer subdivisions, or lighter(object, 20000)')
    if tris > 60000:
        notes.append(f'{tris} triangles is a lot for phones. lighter(object, 20000) makes it lighter')
    if lo[2] < -0.02 * max(hi[2] - lo[2], 0.1):
        notes.append('Part of it is below z = 0, which is the floor')
    keys = bool(bpy.data.actions)
    skins = any(o.type == 'ARMATURE' for o in bpy.context.scene.objects)
    morph = any(o.type == 'MESH' and o.data.shape_keys for o in shapes)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'out.glb'), export_format='GLB', use_renderable=True, export_apply=not morph, export_yup=True, export_animations=keys, export_skins=skins, export_morph=morph, export_cameras=False, export_lights=False, export_image_format='JPEG', export_image_quality=85, export_extras=False)
    return dict(ok=True, triangles=tris, size=[round(hi[0] - lo[0], 3), round(hi[2] - lo[2], 3), round(hi[1] - lo[1], 3)], objects=[o.name for o in shapes][:40], animations=[a.name for a in bpy.data.actions][:20], notes=notes, blender=bpy.app.version_string)


try:
    result = go()
except Wrong as e:
    result = dict(ok=False, error=str(e))
except Exception as e:
    result = dict(ok=False, error=f'{type(e).__name__}: {e}')
with open(os.path.join(HERE, 'result.json'), 'w', encoding='utf-8') as f:
    json.dump(result, f)
