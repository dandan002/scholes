"""
FX trading-hall game: model builder for Blender 4.2 or newer.

HOW TO RUN
  In Blender:   Scripting tab > Open this file > Run (the triangle button)
  Terminal:     blender --background --python build_fx_models.py

WHAT IT MAKES (in OUTPUT_DIR)
  characters/*.glb      one skinned mesh each, all on the same skeleton
  animations.glb        every clip, once. Play these on any character
  props/*.glb           furniture and set pieces
  hall.glb              the furnished trading hall, with SPOT_ marker empties
  town.glb              the town square outside, with its own SPOT_ markers
  *_collision.glb       invisible simple boxes for the player to bump into
  fx_models.blend       everything, ready to edit (FX_BLEND overrides where it goes)

HOW TO REFINE
  Small changes: edit PALETTE, or a make_... function, and run again.
  Hand edits:    open fx_models.blend, sculpt or repaint, then run this with
                 REBUILD = False. It then only exports, and keeps your edits.
                 (REBUILD = True deletes and remakes the FX_MODELS collection.)

CONVENTIONS
  1 unit = 1 metre. Characters face -Y in Blender, which is +Z in Three.js.
  _L is the character's own left. Clips play in place: game code does the moving.
"""
import bpy, bmesh, math, os
from mathutils import Matrix, Vector, Euler

# ------------------------------------------------------------------ settings
REBUILD = True
OUTPUT_DIR = ""          # empty = "fx_models" folder in your home directory
BEVEL = 0.018            # softness of block edges; 0 = razor sharp
FPS = 30

OUT = os.environ.get("FX_OUT") or OUTPUT_DIR or os.path.join(os.path.expanduser("~"), "fx_models")
BLEND = os.environ.get("FX_BLEND") or os.path.join(OUT, "fx_models.blend")
ROOT = "FX_MODELS"

# One tiny texture colours the whole game. Up to 64 entries.
PALETTE = {
    "skin": "E8B48C", "skin_dark": "A66A43", "skin_pale": "F2CDB0", "blush": "D98F72",
    "ink": "26222E", "white": "F4EFE4", "hair": "6B4128", "grey_hair": "D9D6D2",
    "tunic": "5E8C4A", "tunic_dark": "3F6335", "leather": "8A5A33", "boots": "4A3122",
    "robe": "5B3F9E", "robe_dark": "3E2A73", "star": "F6D667", "magic": "7FE6F0",
    "crimson": "A8283A", "crimson_dark": "741A2B", "gold": "E3AE3C", "gold_dark": "AE7A22",
    "steel": "A9B4C2", "steel_dark": "66717F", "plume": "D8413C", "mail": "4C5563",
    "teal": "2F9C95", "teal_dark": "1F6E6B", "orange": "E8833A", "sand": "EBCB8B",
    "ice": "A9D8EE", "frost": "4F83B5", "shell": "F3B9A6", "ermine": "F7F3EA",
    "stone": "B9AE9F", "stone_dark": "8F8578", "stone_light": "D2C8B8", "mortar": "756C61",
    "wood": "9C6B3F", "wood_dark": "6A4527", "wood_light": "C08F5A", "parchment": "EFDDB0",
    "flame": "FFB43B", "flame_core": "FFE99A", "window": "FFE3A0", "rug": "8E2335",
    "book_a": "3E6B8A", "book_b": "A5522F", "book_c": "5A7A3E", "slate": "2E3440",
    "grass": "8DB255", "grass_dark": "6E9A45", "leaf": "5F9147", "leaf_dark": "4A7A3F",
    "path": "CDB58A", "path_light": "DECBA4", "water": "6FC3D8", "foam": "DDF3F5",
    "plaster": "F1E4CB", "plaster_warm": "EBCBA0", "roof_red": "B5523B", "roof_blue": "4B6A9B",
    "roof_dark": "6B4F4A", "hill": "7FA65C", "hill_far": "9DBB82", "blossom": "EFA3B4",
}

# ----------------------------------------------------------------- materials
GRID, CELL = 8, 8

def srgb(hexcode):
    return [int(hexcode[i:i + 2], 16) / 255 for i in (0, 2, 4)]

def make_materials():
    size = GRID * CELL
    img = bpy.data.images.new("fx_palette", size, size, alpha=False)
    px = [1.0] * (size * size * 4)
    for i, code in enumerate(PALETTE.values()):
        r, g, b = srgb(code)
        cx, cy = i % GRID, i // GRID
        for y in range(cy * CELL, (cy + 1) * CELL):
            for x in range(cx * CELL, (cx + 1) * CELL):
                o = (y * size + x) * 4
                px[o:o + 4] = [r, g, b, 1.0]
    img.pixels = px
    img.pack()
    mats = []
    for name in ("fx_matte", "fx_glow"):
        m = bpy.data.materials.new(name)
        if m.node_tree is None:
            m.use_nodes = True
        m.use_backface_culling = True
        nt = m.node_tree
        bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image, tex.interpolation = img, "Closest"
        tex.location = (-320, 200)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.9
        if name == "fx_glow":
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = 1.6
        mats.append(m)
    return mats

# ------------------------------------------------------------- block builder
class Blocks:
    """Collects blocks, then turns them into one mesh. Each block follows one bone."""
    def __init__(self, name):
        self.name = name
        self.v, self.f, self.fcol, self.fmat, self.vbone = [], [], [], [], []

    def _add(self, bm, at, rot, color, bone, glow):
        m = Matrix.Translation(at) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
        base = len(self.v)
        bm.verts.index_update()
        for v in bm.verts:
            self.v.append(m @ v.co)
            self.vbone.append(bone)
        for f in bm.faces:
            self.f.append([base + v.index for v in f.verts])
            self.fcol.append(color)
            self.fmat.append(1 if glow else 0)
        bm.free()

    def box(self, at, size, color, bone="root", rot=(0, 0, 0), top=1.0, bevel=None,
            glow=False, skip=None):
        """top < 1 narrows the upper face. skip = a normal; that side is left open."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            k = top if v.co.z > 0 else 1.0
            v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
        if skip:
            bm.normal_update()
            gone = [f for f in bm.faces if f.normal.dot(Vector(skip)) > 0.9]
            bmesh.ops.delete(bm, geom=gone, context="FACES")
        b = BEVEL if bevel is None else bevel
        if b and not skip and min(size) >= 0.1:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=1,
                            profile=0.5, affect="EDGES")
        self._add(bm, at, rot, color, bone, glow)

    def cyl(self, at, r, h, color, bone="root", sides=8, r2=None, rot=(0, 0, 0), glow=False):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r,
                              radius2=r if r2 is None else r2, depth=h)
        self._add(bm, at, rot, color, bone, glow)

    def prism(self, at, size, color, turn=0):
        """A roof shape. The ridge runs along x; `at` is the middle of its base."""
        w, d, h = size[0] / 2, size[1] / 2, size[2]
        bm = bmesh.new()
        v = [bm.verts.new(c) for c in ((-w, -d, 0), (w, -d, 0), (w, d, 0), (-w, d, 0), (-w, 0, h), (w, 0, h))]
        for f in ((0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (3, 2, 1, 0)):
            bm.faces.new([v[i] for i in f])
        self._add(bm, at, (0, 0, turn), color, "root", False)

    def quad(self, at, w, h, color, glow=False):
        """A flat upright panel facing -Y, for windows and doors. Two triangles instead of twelve."""
        x, y, z = at
        self._face([(x - w / 2, y, z - h / 2), (x + w / 2, y, z - h / 2), (x + w / 2, y, z + h / 2), (x - w / 2, y, z + h / 2)], color, glow)

    def flat(self, at, w, d, color, deg=0):
        """A flat slab lying face up, for paving."""
        c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
        self._face([(at[0] + x * c - y * s, at[1] + x * s + y * c, at[2]) for x, y in
                    ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))], color, False)

    def _face(self, corners, color, glow):
        base = len(self.v)
        self.v += [Vector(c) for c in corners]
        self.vbone += ["root"] * 4
        self.f.append([base, base + 1, base + 2, base + 3])
        self.fcol.append(color)
        self.fmat.append(1 if glow else 0)

    def merge(self, other, at=(0, 0, 0), deg=0, scale=1, bone=None):
        """Add a copy of another set of blocks to this one."""
        m = Matrix.Translation(at) @ Matrix.Rotation(math.radians(deg), 4, "Z") @ Matrix.Scale(scale, 4)
        base = len(self.v)
        self.v += [m @ v for v in other.v]
        self.vbone += [bone or n for n in other.vbone]
        self.f += [[base + i for i in f] for f in other.f]
        self.fcol += other.fcol
        self.fmat += other.fmat

    def build(self, coll, rig=None):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.v, [], self.f)
        for m in MATS:
            me.materials.append(m)
        names = list(PALETTE)
        uv = me.uv_layers.new(name="palette")
        for p in me.polygons:
            i = names.index(self.fcol[p.index])
            p.material_index = self.fmat[p.index]
            for li in p.loop_indices:
                uv.data[li].uv = ((i % GRID + .5) / GRID, (i // GRID + .5) / GRID)
        ob = bpy.data.objects.new(self.name, me)
        coll.objects.link(ob)
        if rig:
            for bone in dict.fromkeys(self.vbone):
                g = ob.vertex_groups.new(name=bone)
                g.add([i for i, b in enumerate(self.vbone) if b == bone], 1.0, "REPLACE")
            ob.parent = rig
            ob.modifiers.new("Armature", "ARMATURE").object = rig
        return ob

# ------------------------------------------------------------------ skeleton
BONES = [  # name, parent, head, tail
    ("root", None, (0, 0, 0), (0, 0, .15)),
    ("hips", "root", (0, 0, .50), (0, 0, .62)),
    ("spine", "hips", (0, 0, .62), (0, 0, 1.0)),
    ("head", "spine", (0, 0, 1.02), (0, 0, 1.45)),
]
for _s, _x in (("L", 1), ("R", -1)):
    BONES += [
        (f"arm_{_s}", "spine", (.32 * _x, 0, .95), (.32 * _x, 0, .74)),
        (f"forearm_{_s}", f"arm_{_s}", (.32 * _x, 0, .74), (.32 * _x, 0, .54)),
        (f"leg_{_s}", "hips", (.12 * _x, 0, .50), (.12 * _x, 0, .27)),
        (f"shin_{_s}", f"leg_{_s}", (.12 * _x, 0, .27), (.12 * _x, 0, .04)),
    ]
BONES.append(("prop_R", "forearm_R", (-.32, 0, .56), (-.32, -.18, .56)))  # held item

def make_armature(coll):
    arm = bpy.data.armatures.new("fx_skeleton")
    ob = bpy.data.objects.new("fx_skeleton_tmp", arm)
    coll.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    for name, parent, head, tail in BONES:
        b = arm.edit_bones.new(name)
        b.head, b.tail = head, tail
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.data.objects.remove(ob)
    return arm

# ---------------------------------------------------------------- characters
def body(b, skin="skin", top="tunic", sleeve=None, hand=None, legs="boots", boots="boots",
         belly=.28, robe=None, brow="ink"):
    """The shared base: head, face, torso, arms, legs. robe = colour of a long skirt."""
    sleeve, hand = sleeve or top, hand or skin
    b.box((0, 0, .80), (.48, belly, .42), top, "spine", top=.94)
    b.box((0, 0, .545), (.46, belly - .01, .13), robe or legs, "hips")
    for s, x in (("L", 1), ("R", -1)):
        b.box((.12 * x, 0, .385), (.19, .21, .25), legs, f"leg_{s}")
        b.box((.12 * x, 0, .20), (.18, .20, .20), legs, f"shin_{s}")
        b.box((.12 * x, -.035, .06), (.20, .29, .12), boots, f"shin_{s}")
        b.box((.32 * x, 0, .855), (.15, .17, .25), sleeve, f"arm_{s}")
        b.box((.32 * x, 0, .67), (.15, .17, .17), sleeve, f"forearm_{s}")
        b.box((.32 * x, 0, .56), (.13, .15, .11), hand, f"forearm_{s}")
    if robe:
        b.box((0, 0, .34), (.60, max(.44, belly + .06), .46), robe, "hips", top=.80)
    b.box((0, 0, 1.24), (.44, .42, .42), skin, "head", bevel=.03)
    for x in (.105, -.105):
        b.box((x, -.213, 1.26), (.055, .02, .085), "ink", "head")
        b.box((x, -.217, 1.335), (.10, .025, .025), brow, "head")
    b.box((0, -.225, 1.195), (.07, .06, .07), skin, "head")

def make_apprentice(b):
    body(b, top="tunic", legs="wood_dark")
    b.box((0, 0, .60), (.50, .30, .06), "leather", "spine")
    b.box((0, -.155, .60), (.08, .02, .08), "gold", "spine")
    b.box((0, 0, .985), (.40, .32, .09), "tunic_dark", "spine")
    b.box((0, .19, .90), (.30, .12, .20), "tunic_dark", "spine")          # hood, down
    b.box((0, .01, 1.455), (.47, .45, .10), "hair", "head")
    b.box((0, .20, 1.32), (.46, .07, .24), "hair", "head")
    b.box((.10, -.20, 1.42), (.22, .06, .08), "hair", "head", rot=(0, 14, 0))
    b.box((0, -.215, 1.115), (.12, .02, .025), "blush", "head")
    b.box((.02, -.15, .80), (.55, .02, .06), "leather", "spine", rot=(0, -42, 0))
    b.box((-.27, .06, .54), (.10, .22, .20), "leather", "hips")           # satchel
    b.box((-.325, .06, .55), (.02, .12, .06), "gold", "hips")

def make_wizard(b):
    body(b, skin="skin_pale", top="robe", robe="robe", brow="grey_hair", belly=.30)
    b.box((0, 0, .60), (.50, .32, .06), "star", "spine")
    b.box((0, 0, .13), (.62, .48, .05), "robe_dark", "hips")
    for x in (.32, -.32):
        b.box((x, 0, .625), (.20, .22, .09), "robe_dark", "forearm_L" if x > 0 else "forearm_R")
    b.box((0, -.20, 1.06), (.34, .12, .20), "grey_hair", "head")          # beard, in steps
    b.box((0, -.215, .91), (.24, .10, .16), "grey_hair", "head")
    b.box((0, -.22, .79), (.13, .08, .12), "grey_hair", "head")
    b.box((0, -.245, 1.15), (.24, .05, .05), "white", "head")
    for x in (.235, -.235):
        b.box((x, .04, 1.20), (.05, .28, .26), "grey_hair", "head")
    b.cyl((0, 0, 1.45), .40, .05, "robe_dark", "head", sides=8, rot=(0, 0, 22.5))
    b.box((0, 0, 1.55), (.40, .40, .17), "robe", "head", top=.82)
    b.box((0, 0, 1.50), (.42, .42, .05), "star", "head")
    b.box((.02, .03, 1.71), (.29, .29, .18), "robe", "head", rot=(-8, 6, 0), top=.75)
    b.box((.06, .09, 1.86), (.18, .18, .16), "robe", "head", rot=(-22, 16, 0), top=.65)
    b.box((.12, .17, 1.96), (.10, .10, .13), "robe", "head", rot=(-50, 35, 0), top=.5, bevel=0)
    b.box((-.08, -.205, 1.59), (.06, .02, .06), "star", "head", rot=(0, 45, 0))
    b.cyl((-.32, -.13, .82), .025, 1.60, "wood", "prop_R", sides=6)       # staff
    for a in range(4):
        dx, dy = math.cos(a * math.pi / 2) * .07, math.sin(a * math.pi / 2) * .07
        b.box((-.32 + dx, -.13 + dy, 1.68), (.03, .03, .20), "wood_dark", "prop_R")
    b.cyl((-.32, -.13, 1.72), 0, .11, "magic", "prop_R", sides=6, r2=.065, glow=True)
    b.cyl((-.32, -.13, 1.83), .065, .11, "magic", "prop_R", sides=6, r2=0, glow=True)

def make_minister(b):
    body(b, skin="skin", top="crimson", robe="crimson", belly=.42)
    b.box((0, -.20, .74), (.36, .10, .26), "crimson_dark", "spine")       # proud belly
    b.box((0, 0, .60), (.50, .45, .06), "gold", "spine")
    b.box((0, 0, .13), (.62, .50, .05), "gold", "hips")
    b.box((0, 0, 1.00), (.58, .44, .09), "ermine", "spine")
    for x in (.12, -.12):
        b.box((x, -.225, .90), (.035, .03, .20), "gold", "spine", rot=(0, 22 if x > 0 else -22, 0))
    b.cyl((0, -.265, .79), .06, .03, "gold", "spine", rot=(90, 0, 0))
    for x, bn in ((.32, "forearm_L"), (-.32, "forearm_R")):
        b.box((x, 0, .625), (.18, .20, .06), "ermine", bn)
    b.box((0, -.24, 1.145), (.28, .05, .045), "ink", "head")              # moustache
    for x in (.155, -.155):
        b.box((x, -.24, 1.175), (.04, .05, .07), "ink", "head", rot=(0, 25 if x > 0 else -25, 0))
    for x in (.10, -.10):                                                 # angry brows
        b.box((x, -.225, 1.345), (.13, .035, .035), "ink", "head", rot=(0, -20 if x > 0 else 20, 0))
    b.cyl((-.105, -.228, 1.26), .068, .012, "gold", "head", rot=(90, 0, 0))   # monocle
    b.cyl((-.105, -.231, 1.26), .050, .014, "ice", "head", rot=(90, 0, 0))
    b.box((-.105, -.240, 1.26), (.03, .01, .06), "ink", "head")
    b.box((0, .02, 1.47), (.50, .48, .07), "ink", "head")
    b.box((0, .03, 1.55), (.38, .36, .12), "crimson_dark", "head")
    b.box((0, .02, 1.51), (.40, .38, .035), "gold", "head")
    b.box((.18, .05, 1.66), (.04, .12, .26), "white", "head", rot=(-20, 14, 0))
    b.cyl((-.32, -.06, .56), .04, .34, "parchment", "prop_R", rot=(0, 90, 90))  # tax scroll
    b.cyl((-.32, -.06, .56), .045, .05, "crimson_dark", "prop_R", rot=(0, 90, 90))

def make_guard(b):
    body(b, skin="skin_dark", top="steel", sleeve="mail", hand="steel_dark",
         legs="mail", boots="steel_dark", belly=.32)
    b.box((0, -.165, .82), (.26, .02, .30), "crimson", "spine")
    b.box((0, -.18, .84), (.10, .02, .10), "gold", "spine", rot=(0, 45, 0))
    b.box((0, 0, .60), (.50, .34, .06), "leather", "spine")
    for y in (-.155, .155):
        b.box((0, y, .47), (.24, .03, .22), "crimson", "hips")
    for x, s in ((.33, "L"), (-.33, "R")):
        b.box((x, 0, .965), (.22, .24, .12), "steel", f"arm_{s}", top=.8)
        b.box((x, 0, .885), (.18, .20, .05), "steel_dark", f"arm_{s}")
    b.box((0, .015, 1.42), (.49, .47, .17), "steel", "head", top=.85)     # helmet
    b.box((0, .02, 1.345), (.51, .49, .035), "steel_dark", "head")
    b.box((0, .215, 1.22), (.48, .06, .26), "steel", "head")
    for x in (.225, -.225):
        b.box((x, .02, 1.21), (.05, .36, .28), "steel", "head")
    b.box((0, -.235, 1.27), (.045, .04, .18), "steel_dark", "head")
    b.box((0, .04, 1.56), (.07, .40, .13), "plume", "head")
    b.box((0, .25, 1.47), (.07, .09, .24), "plume", "head")
    b.cyl((-.32, -.13, .95), .022, 1.86, "wood_dark", "prop_R", sides=6)  # halberd
    b.box((-.32, -.13, 1.98), (.05, .05, .26), "steel", "prop_R", top=.15)
    b.box((-.32, -.25, 1.74), (.03, .18, .24), "steel", "prop_R", rot=(90, 0, 0), top=.6)
    b.box((-.32, -.03, 1.74), (.03, .12, .06), "steel_dark", "prop_R")

def make_merchant(b):
    body(b, skin="skin_dark", top="sand", robe="teal", sleeve="teal", belly=.34)
    b.box((0, 0, .80), (.52, .37, .40), "teal", "spine", top=.94)
    b.box((0, -.185, .80), (.20, .03, .39), "sand", "spine")
    b.box((0, 0, .61), (.53, .39, .09), "orange", "spine")
    b.box((.14, -.20, .50), (.09, .03, .22), "orange", "hips")
    b.box((0, 0, .13), (.62, .48, .05), "gold", "hips")
    b.box((0, 0, 1.45), (.50, .48, .13), "ermine", "head", rot=(0, 5, 0))  # turban
    b.box((0, .01, 1.55), (.42, .40, .11), "ermine", "head", rot=(0, -6, 0))
    b.box((0, .02, 1.63), (.26, .25, .09), "orange", "head")
    b.box((0, -.25, 1.47), (.08, .03, .10), "crimson", "head", rot=(0, 45, 0))
    b.box((0, -.205, 1.07), (.30, .07, .12), "ink", "head", top=1.15)
    b.box((0, -.235, 1.145), (.20, .04, .035), "ink", "head")
    b.box((.32, -.12, .50), (.17, .15, .17), "leather", "forearm_L", top=.7)   # coin purse
    b.box((.32, -.12, .60), (.13, .11, .04), "gold", "forearm_L")

def make_courier(b):
    body(b, skin="skin_pale", top="frost", legs="mail", boots="leather")
    b.box((0, 0, .60), (.50, .30, .06), "leather", "spine")
    b.box((0, 0, .99), (.44, .34, .09), "ice", "spine")
    b.box((0, .165, .70), (.46, .04, .60), "frost", "spine", top=.75)      # short cape
    b.box((0, .01, 1.44), (.48, .46, .09), "orange", "head")
    b.box((0, .21, 1.31), (.46, .05, .22), "orange", "head")
    b.box((0, 0, 1.51), (.50, .48, .09), "frost", "head", top=.85)
    b.box((0, -.25, 1.47), (.30, .12, .03), "frost", "head")
    b.box((-.24, .08, 1.64), (.03, .10, .30), "white", "head", rot=(-28, -8, 0))
    b.box((0, -.215, 1.11), (.16, .02, .035), "white", "head")
    b.box((.02, -.15, .80), (.55, .02, .06), "leather", "spine", rot=(0, 42, 0))
    b.box((.28, .04, .54), (.11, .26, .22), "leather", "hips")
    b.box((-.32, -.12, .56), (.18, .02, .13), "parchment", "prop_R")       # sealed letter
    b.box((-.32, -.135, .56), (.045, .02, .045), "crimson", "prop_R", rot=(0, 45, 0))

def make_king(b):
    body(b, skin="skin", top="gold", robe="crimson", sleeve="crimson", belly=.36, brow="hair")
    b.box((0, -.185, .80), (.14, .03, .38), "ermine", "spine")
    b.box((0, 0, .60), (.50, .39, .07), "gold_dark", "spine")
    b.box((0, 0, 1.00), (.62, .46, .11), "ermine", "spine")
    b.box((0, .225, .56), (.62, .05, .90), "crimson", "spine", top=.85)    # cape
    b.box((0, .225, .12), (.64, .06, .07), "ermine", "spine")
    b.box((0, 0, .13), (.62, .50, .06), "ermine", "hips")
    b.box((0, -.20, 1.075), (.40, .12, .17), "hair", "head", top=1.1)
    b.box((0, -.21, .965), (.26, .10, .09), "hair", "head")
    b.box((0, -.245, 1.15), (.24, .05, .05), "hair", "head")
    b.box((0, .20, 1.28), (.47, .08, .34), "hair", "head")
    b.box((0, 0, 1.47), (.47, .45, .09), "gold", "head")                   # crown
    for x, y in ((-.2, -.19), (0, -.19), (.2, -.19), (-.2, .19), (0, .19), (.2, .19), (-.2, 0), (.2, 0)):
        b.box((x, y, 1.56), (.085, .07, .12), "gold", "head", top=.35)
    b.box((0, -.23, 1.47), (.06, .02, .06), "plume", "head", rot=(0, 45, 0))
    for x in (.14, -.14):
        b.box((x, -.23, 1.47), (.04, .02, .04), "magic", "head", rot=(0, 45, 0))
    b.box((0, 0, 1.51), (.36, .34, .06), "crimson_dark", "head")

def make_farmer(b):
    body(b, skin="skin", top="wood_light", sleeve="ermine", legs="book_a", boots="boots", belly=.34, brow="grey_hair")
    for x in (.13, -.13):
        b.box((x, -.175, .84), (.07, .02, .36), "book_a", "spine")
    b.box((0, 0, .60), (.50, .37, .10), "book_a", "spine")
    b.box((0, -.20, 1.08), (.34, .08, .14), "grey_hair", "head")
    h = Blocks("h"); prop_hat_straw(h); b.merge(h, bone="head")

def make_traveller(b):
    body(b, skin="skin_dark", top="mail", robe="mail", sleeve="mail", belly=.30)
    b.box((0, .02, 1.44), (.52, .50, .16), "slate", "head", top=.8)
    b.box((0, .20, 1.24), (.52, .10, .46), "slate", "head")
    for x in (.24, -.24):
        b.box((x, .03, 1.24), (.06, .44, .46), "slate", "head")
    b.box((0, -.215, 1.12), (.36, .04, .13), "crimson_dark", "head")
    b.box((0, 0, 1.00), (.56, .42, .12), "slate", "spine")
    b.box((0, .20, .58), (.58, .05, .84), "slate", "spine", top=.8)
    b.box((0, -.17, .97), (.09, .03, .09), "magic", "spine", rot=(0, 45, 0))

def make_baker(b):
    body(b, skin="skin_pale", top="ermine", legs="wood_dark", belly=.42, brow="hair")
    b.box((0, -.20, .70), (.34, .06, .42), "parchment", "spine")
    b.box((0, 0, .60), (.50, .45, .05), "wood_light", "spine")
    b.box((0, 0, 1.46), (.46, .44, .12), "white", "head")
    b.box((0, .01, 1.61), (.56, .54, .22), "white", "head", bevel=.07)
    b.box((0, -.235, 1.145), (.26, .05, .05), "hair", "head")
    for x in (.14, -.14):
        b.box((x, -.215, 1.18), (.07, .02, .05), "blush", "head")

def make_hatter(b):
    body(b, skin="skin", top="robe", sleeve="robe", legs="ink", belly=.28, brow="orange")
    b.box((0, -.15, .84), (.16, .02, .32), "ermine", "spine")
    b.box((0, -.165, .97), (.20, .04, .08), "star", "spine")
    b.box((0, .20, 1.28), (.47, .08, .34), "orange", "head")
    for x in (.24, -.24):
        b.box((x, 0, 1.28), (.06, .30, .24), "orange", "head")
    for i, c in enumerate(("ink", "crimson", "teal")):                    # three hats at once
        b.box((0, 0, 1.46 + i * .20), (.56 - i * .08, .54 - i * .08, .05), c, "head")
        b.box((0, 0, 1.56 + i * .20), (.38 - i * .05, .36 - i * .05, .16), c, "head")

def make_dyer(b):
    body(b, skin="skin_dark", top="ermine", sleeve="blossom", robe="frost", hand="robe", belly=.30, brow="ink")
    b.box((0, -.17, .72), (.32, .04, .40), "sand", "spine")
    for x, z, c in ((-.08, .82, "crimson"), (.07, .70, "teal"), (-.03, .60, "star")):
        b.box((x, -.195, z), (.09, .02, .08), c, "spine")
    b.box((0, .01, 1.46), (.48, .46, .12), "ink", "head")
    b.box((0, .20, 1.24), (.46, .09, .44), "ink", "head")
    b.box((0, .06, 1.60), (.24, .24, .18), "ink", "head", bevel=.05)
    b.box((0, 0, 1.42), (.50, .48, .06), "star", "head")

CHARACTERS = {"apprentice": make_apprentice, "wizard": make_wizard, "minister": make_minister,
              "guard": make_guard, "merchant": make_merchant, "courier": make_courier,
              "king": make_king, "farmer": make_farmer, "traveller": make_traveller, "baker": make_baker,
              "hatter": make_hatter, "dyer": make_dyer}

# ---------------------------------------------------------------- animations
# Angles are degrees around world axes, relative to the parent bone.
# Limbs hanging down: -X swings forward. Upright bones: +X leans forward.
# "root@" / "hips@" move the bone, in metres. prop_R stays upright unless set.
LOOSE = {"arm_L": (0, -4, 0), "arm_R": (0, 4, 0), "forearm_L": (-8, 0, 0), "forearm_R": (-8, 0, 0)}

def P(**k):
    pose = dict(LOOSE)
    for name, val in k.items():
        pose[name.replace("_AT", "@")] = val
    return pose

def mirror(p):
    out = {}
    for n, (x, y, z) in p.items():
        m = n[:-1] + {"L": "R", "R": "L"}[n[-1]] if n[-2:] in ("_L", "_R") else n
        out[m] = (-x, y, z) if n.endswith("@") else (x, -y, -z)
    return out

STEP = P(leg_L=(-32, 0, 0), leg_R=(28, 0, 0), shin_L=(4, 0, 0), shin_R=(14, 0, 0),
         arm_L=(26, -4, 0), arm_R=(-26, 4, 0), forearm_L=(-12, 0, 0), forearm_R=(-22, 0, 0),
         spine=(4, 0, -5), hips_AT=(0, 0, -.045))
PASS = P(leg_L=(2, 0, 0), leg_R=(-14, 0, 0), shin_R=(48, 0, 0), spine=(4, 0, 0),
         arm_L=(2, -4, 0), arm_R=(-2, 4, 0), hips_AT=(0, 0, .01))
RUN_STEP = P(leg_L=(-52, 0, 0), leg_R=(38, 0, 0), shin_L=(18, 0, 0), shin_R=(42, 0, 0),
             arm_L=(48, -6, 0), arm_R=(-48, 6, 0), forearm_L=(-70, 0, 0), forearm_R=(-85, 0, 0),
             spine=(15, 0, -9), head=(-9, 0, 5), hips_AT=(0, 0, -.03))
RUN_PASS = P(leg_L=(-6, 0, 0), leg_R=(-26, 0, 0), shin_L=(12, 0, 0), shin_R=(88, 0, 0),
             arm_L=(4, -8, 0), arm_R=(-4, 8, 0), forearm_L=(-78, 0, 0), forearm_R=(-78, 0, 0),
             spine=(13, 0, 0), head=(-8, 0, 0), hips_AT=(0, 0, .05))
LYING = P(root=(-90, 0, 0), root_AT=(0, .55, .23), arm_L=(-10, -62, 0), arm_R=(-10, 62, 0),
          leg_L=(-6, -12, 0), leg_R=(-14, 10, 0), shin_R=(24, 0, 0), head=(4, 0, 14))

CLIPS = {
    "idle": [(0, P()), (30, P(spine=(2.5, 0, 0), head=(-2, 0, 0), arm_L=(0, -7, 0), arm_R=(0, 7, 0),
                              hips_AT=(0, 0, -.008))), (60, P())],
    "walk": [(0, STEP), (6, PASS), (12, mirror(STEP)), (18, mirror(PASS)), (24, STEP)],
    # Same rhythm as "walk" (left, right, left), so the game can blend between them.
    "run": [(0, RUN_STEP), (5, RUN_PASS), (10, mirror(RUN_STEP)), (15, mirror(RUN_PASS)), (20, RUN_STEP)],
    "talk": [(0, P(forearm_L=(-45, 0, 0), arm_L=(-15, -6, 0))),
             (12, P(forearm_L=(-85, 0, 0), arm_L=(-30, -16, 0), head=(5, 0, 6), spine=(2, 0, 0))),
             (24, P(forearm_L=(-55, 0, 0), arm_L=(-20, -28, 0), head=(-3, 0, -5))),
             (36, P(forearm_L=(-90, 0, 0), arm_L=(-34, -10, 0), head=(6, 0, 0))),
             (48, P(forearm_L=(-45, 0, 0), arm_L=(-15, -6, 0)))],
    "bow": [(0, P()), (14, P(spine=(48, 0, 0), head=(14, 0, 0), arm_R=(-40, 10, 0), forearm_R=(-70, 0, 0),
                             arm_L=(25, -14, 0), prop_R=(60, 0, 0))),
            (28, P(spine=(48, 0, 0), head=(14, 0, 0), arm_R=(-40, 10, 0), forearm_R=(-70, 0, 0),
                   arm_L=(25, -14, 0), prop_R=(60, 0, 0))), (44, P())],
    "cast": [(0, P()), (12, P(spine=(14, 0, 0), head=(8, 0, 0), arm_L=(-20, -10, 0), arm_R=(-20, 10, 0),
                              hips_AT=(0, 0, -.03))),
             (22, P(spine=(-10, 0, 0), head=(-14, 0, 0), arm_L=(-150, -22, 0), arm_R=(-130, 22, 0),
                    hips_AT=(0, 0, .02))),
             (36, P(spine=(-7, 0, 0), head=(-10, 0, 0), arm_L=(-142, -34, 0), arm_R=(-124, 26, 0))),
             (50, P(spine=(-10, 0, 0), head=(-14, 0, 0), arm_L=(-150, -22, 0), arm_R=(-130, 22, 0))),
             (66, P())],
    "point": [(0, P()), (6, P(arm_L=(30, -10, 0), forearm_L=(-70, 0, 0), spine=(-6, 0, 10))),
              (11, P(arm_L=(-96, -4, 0), forearm_L=(0, 0, 0), spine=(14, 0, -12), head=(-6, 0, 10))),
              (15, P(arm_L=(-86, -4, 0), forearm_L=(0, 0, 0), spine=(10, 0, -10), head=(-4, 0, 8))),
              (40, P(arm_L=(-88, -4, 0), forearm_L=(0, 0, 0), spine=(11, 0, -10), head=(-4, 0, 8))),
              (54, P())],
    "cheer": [(0, P()), (6, P(leg_L=(-24, 0, 0), leg_R=(-24, 0, 0), shin_L=(46, 0, 0), shin_R=(46, 0, 0),
                              hips_AT=(0, 0, -.05), arm_L=(20, -10, 0), arm_R=(20, 10, 0))),
              (13, P(root_AT=(0, 0, .28), arm_L=(-165, -18, 0), arm_R=(-165, 18, 0), head=(-10, 0, 0),
                     shin_L=(25, 0, 0), shin_R=(35, 0, 0))),
              (20, P(arm_L=(-150, -28, 0), arm_R=(-150, 28, 0), hips_AT=(0, 0, -.03))),
              (27, P(root_AT=(0, 0, .20), arm_L=(-165, -14, 0), arm_R=(-165, 14, 0), head=(-10, 0, 0),
                     shin_L=(35, 0, 0), shin_R=(20, 0, 0))),
              (34, P(arm_L=(-120, -28, 0), arm_R=(-120, 28, 0), hips_AT=(0, 0, -.03))), (46, P())],
    # Guard: wind up and hurl. Lines up with "thrown" when both start together.
    "shove": [(0, P()), (8, P(arm_L=(-60, -8, 0), arm_R=(-50, 8, 0), forearm_L=(-40, 0, 0),
                              forearm_R=(-40, 0, 0), spine=(8, 0, 0))),
              (17, P(arm_L=(-50, -8, 0), arm_R=(-40, 8, 0), forearm_L=(-85, 0, 0), forearm_R=(-85, 0, 0),
                     spine=(-12, 0, 0), leg_R=(16, 0, 0))),
              (22, P(arm_L=(-94, -4, 0), arm_R=(-88, 4, 0), forearm_L=(0, 0, 0), forearm_R=(0, 0, 0),
                     spine=(24, 0, 0), leg_L=(-26, 0, 0), leg_R=(22, 0, 0), hips_AT=(0, 0, -.03))),
              (32, P(arm_L=(-80, -4, 0), arm_R=(-74, 4, 0), spine=(18, 0, 0), leg_L=(-22, 0, 0),
                     leg_R=(20, 0, 0), hips_AT=(0, 0, -.03))), (48, P())],
    # Player: startled, hoisted, flung onto their back, bounce. Ends lying down.
    "thrown": [(0, P()), (6, P(arm_L=(-40, -40, 0), arm_R=(-40, 40, 0), head=(-12, 0, 0), spine=(-6, 0, 0))),
               (17, P(root_AT=(0, 0, .30), arm_L=(-20, -80, 0), arm_R=(-20, 80, 0), leg_L=(-35, 0, 0),
                      leg_R=(15, 0, 0), shin_L=(50, 0, 0), shin_R=(40, 0, 0), head=(10, 0, 0))),
               (25, P(root=(-50, 0, 0), root_AT=(0, .15, .75), arm_L=(-120, -40, 0), arm_R=(-120, 40, 0),
                      leg_L=(-60, 0, 0), leg_R=(-35, 0, 0), shin_L=(20, 0, 0), shin_R=(40, 0, 0))),
               (33, dict(LYING, leg_L=(-70, 0, 0), leg_R=(-55, 0, 0))),
               (38, dict(LYING, **{"root@": (0, .55, .33), "leg_L": (-30, 0, 0), "leg_R": (-40, 0, 0)})),
               (43, LYING), (60, LYING)],
    "get_up": [(0, LYING), (14, P(root=(-45, 0, 0), root_AT=(0, .45, .06), spine=(34, 0, 0), head=(16, 0, 0),
                                 arm_L=(35, -20, 0), arm_R=(35, 20, 0), leg_L=(-45, 0, 0), leg_R=(-45, 0, 0))),
               (28, P(root_AT=(0, .12, -.17), spine=(32, 0, 0), leg_L=(-85, 0, 0), shin_L=(85, 0, 0),
                      leg_R=(-70, 0, 0), shin_R=(100, 0, 0), arm_L=(-30, -10, 0), arm_R=(-30, 10, 0))),
               (40, P(spine=(8, 0, 0), head=(0, 0, 18))), (47, P(head=(0, 0, -18))), (56, P())],
}

def key_pose(rig, frame, pose):
    def turned(name):                       # sideways first, then forward/up
        return Euler([math.radians(a) for a in pose.get(name, (0, 0, 0))], "ZYX").to_matrix()
    for pb in rig.pose.bones:
        rest = pb.bone.matrix_local.to_3x3()
        e = turned(pb.name)
        if pb.name == "prop_R":             # cancel the arm, so staffs and halberds stay upright
            e = (turned("spine") @ turned("arm_R") @ turned("forearm_R")).inverted() @ e
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (rest.inverted() @ e @ rest).to_quaternion()
        pb.keyframe_insert("rotation_quaternion", frame=frame, group=pb.name)
        if pb.name in ("root", "hips"):
            pb.location = rest.inverted() @ Vector(pose.get(pb.name + "@", (0, 0, 0)))
            pb.keyframe_insert("location", frame=frame, group=pb.name)

def make_clips(rig):
    """Each clip becomes an action on its own muted NLA track of the apprentice's rig."""
    bpy.context.view_layer.update()
    ad = rig.animation_data_create()
    for name, keys in CLIPS.items():
        act = bpy.data.actions.new(name)
        ad.action = act
        for frame, pose in keys:
            key_pose(rig, frame, pose)
        slot = getattr(ad, "action_slot", None)
        ad.action = None
        track = ad.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, act)
        if slot is not None and strip.action_slot is None:
            strip.action_slot = slot
        track.mute = True
        act.use_fake_user = True
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix()

# --------------------------------------------------------------------- props
# Props face -Y, sit on z = 0 and are centred on x, y.
def prop_desk(b):
    b.box((0, 0, .72), (1.9, .85, .08), "wood")
    b.box((0, .30, .36), (1.7, .06, .64), "wood_dark")
    for x in (-.82, .82):
        b.box((x, 0, .34), (.14, .72, .68), "wood_dark")
    b.box((0, -.05, .775), (.62, .44, .03), "leather")                    # open ledger
    for x in (-.14, .14):
        b.box((x, -.05, .80), (.27, .38, .03), "parchment", rot=(0, 4 if x < 0 else -4, 0))
        for i in range(5):
            b.box((x, .08 - i * .06, .822), (.18, .012, .004), "ink", rot=(0, 4 if x < 0 else -4, 0))
    b.cyl((.48, .14, .80), .05, .09, "slate")                             # ink and quill
    b.box((.50, .15, .95), (.02, .06, .26), "white", rot=(-14, 16, 0))
    for i, (x, y, n) in enumerate(((-.50, .10, 5), (-.60, -.02, 3), (-.48, -.08, 2))):
        b.cyl((x, y, .76 + n * .0125), .05, n * .025, "gold" if i != 1 else "steel", sides=8)
    b.cyl((.74, .22, .82), .03, .12, "white", sides=6)
    b.cyl((.74, .22, .915), .02, .07, "flame", sides=5, r2=0, glow=True)
    b.cyl((.74, .22, .765), .07, .015, "gold_dark")

def prop_stool(b):
    b.cyl((0, 0, .44), .21, .07, "wood_light")
    for a in range(3):
        t = math.radians(a * 120 + 90)
        b.box((math.cos(t) * .13, math.sin(t) * .13, .21), (.05, .05, .42), "wood_dark")

def prop_ladder_board(b):
    """Blank slate face is 2.2 x 1.5 m, centred 1.75 m up. The game draws the spot ladder on it."""
    b.box((0, .02, 1.75), (2.2, .05, 1.5), "slate")
    for x in (-1.15, 1.15):
        b.box((x, 0, 1.32), (.12, .14, 2.64), "wood")
    for z in (.95, 2.55):
        b.box((0, 0, z), (2.42, .13, .12), "wood")
    b.box((0, 0, 2.70), (.7, .14, .20), "wood_dark")
    b.cyl((0, -.08, 2.70), .075, .03, "gold", rot=(90, 0, 0))
    b.box((0, -.08, .99), (1.0, .10, .03), "wood_light")
    for x in (-1.15, 1.15):
        b.box((x, 0, .05), (.20, .60, .10), "wood_dark")

def prop_wizard_table(b):
    """Projections float above the crystal, from about 1.2 m up."""
    b.cyl((0, 0, .06), .55, .12, "stone_dark", rot=(0, 0, 22.5))
    b.cyl((0, 0, .42), .22, .62, "stone", r2=.30)
    b.cyl((0, 0, .78), .88, .11, "robe_dark", rot=(0, 0, 22.5))
    b.cyl((0, 0, .845), .80, .03, "star", rot=(0, 0, 22.5))
    b.cyl((0, 0, .853), .74, .03, "slate", rot=(0, 0, 22.5))
    for a in range(8):                                                    # rune ring
        t = math.radians(a * 45)
        b.box((math.cos(t) * .58, math.sin(t) * .58, .872), (.13, .035, .012), "magic",
              rot=(0, 0, a * 45 + (90 if a % 2 else 0)), glow=True)
    b.cyl((0, 0, .90), .15, .07, "gold_dark", r2=.10)
    b.cyl((0, 0, .98), .04, .12, "magic", sides=6, r2=.10, glow=True)
    b.cyl((0, 0, 1.13), .10, .18, "magic", sides=6, r2=0, glow=True)

def prop_bookshelf(b):
    b.box((0, .17, 1.1), (1.5, .04, 2.2), "wood_dark")
    for x in (-.74, .74):
        b.box((x, 0, 1.1), (.08, .38, 2.2), "wood")
    for z in (.06, .58, 1.10, 1.62, 2.16):
        b.box((0, 0, z), (1.5, .38, .07), "wood")
    cols = ["book_a", "book_b", "book_c", "crimson_dark", "robe", "gold_dark", "teal_dark"]
    n = 0
    for z in (.095, .615, 1.135, 1.655):
        x = -.67
        while x < .58:
            w, h = .07 + .035 * (n * 7 % 3), .27 + .05 * (n * 5 % 4)
            if n % 9 != 6:                                                # leave a few gaps
                b.box((x + w / 2, .02, z + h / 2), (w - .006, .24, h), cols[n * 3 % 7], bevel=0)
            x += w
            n += 1

def prop_throne(b):
    b.box((0, 0, .28), (.86, .74, .40), "wood_dark")
    b.box((0, -.02, .52), (.70, .62, .10), "crimson")
    b.box((0, .32, 1.10), (.86, .12, 1.30), "gold_dark")
    b.box((0, .25, 1.10), (.62, .06, 1.00), "crimson")
    for x in (-.40, .40):
        b.box((x, -.02, .72), (.10, .66, .10), "gold")
        b.box((x, -.32, .56), (.10, .10, .28), "gold")
        b.box((x, .32, 1.84), (.14, .16, .20), "gold", top=.4)
    b.box((0, .32, 1.84), (.30, .14, .26), "gold", top=.4)
    b.box((0, .24, 1.82), (.09, .03, .09), "plume", rot=(0, 45, 0))

def prop_lectern(b):
    b.box((0, 0, .05), (.60, .50, .10), "wood_dark")
    b.box((0, 0, .55), (.34, .28, .95), "wood", top=.8)
    b.box((0, 0, 1.08), (.72, .52, .06), "wood_light", rot=(-18, 0, 0))
    b.box((0, 0, 1.13), (.48, .36, .03), "parchment", rot=(-18, 0, 0))
    b.box((0, -.145, .62), (.18, .02, .24), "crimson")
    b.box((0, -.16, .63), (.09, .02, .09), "gold", rot=(0, 45, 0))

def prop_pillar(b):
    b.box((0, 0, .15), (.80, .80, .30), "stone_dark")
    b.cyl((0, 0, 1.95), .28, 3.4, "stone_light", rot=(0, 0, 22.5), r2=.25)
    b.box((0, 0, .36), (.64, .64, .14), "stone")
    b.box((0, 0, 3.66), (.64, .64, .16), "stone")
    b.box((0, 0, 3.86), (.80, .80, .26), "stone_dark")

def prop_torch(b):
    b.box((0, 0, 0), (.14, .05, .26), "steel_dark")
    b.box((0, -.12, .02), (.05, .24, .05), "steel_dark")
    b.cyl((0, -.22, .08), .05, .30, "wood_dark", sides=6, r2=.07)
    b.cyl((0, -.22, .25), .09, .07, "steel_dark", sides=6)
    b.cyl((0, -.22, .39), .085, .24, "flame", sides=6, r2=0, glow=True)
    b.cyl((0, -.26, .35), .05, .14, "flame_core", sides=5, r2=0, glow=True)

def prop_chest(b):
    b.box((0, 0, .22), (.80, .50, .40), "wood")
    b.box((0, .20, .60), (.80, .12, .46), "wood", rot=(-14, 0, 0))
    b.box((0, 0, .41), (.70, .40, .06), "gold_dark")
    for i in range(14):
        b.cyl((math.sin(i * 2.4) * .28, math.cos(i * 1.7) * .13, .45 + (i % 3) * .022), .06, .025,
              "gold", rot=(i * 23 % 40 - 20, i * 31 % 40 - 20, 0))
    for x in (-.30, .30):
        b.box((x, 0, .22), (.07, .53, .42), "steel_dark")
    b.box((0, -.265, .34), (.13, .03, .14), "gold")

def prop_scales(b):
    b.box((0, 0, .04), (.34, .24, .08), "wood_dark")
    b.cyl((0, 0, .38), .025, .62, "gold_dark", sides=6)
    b.box((0, 0, .68), (.70, .035, .035), "gold", rot=(0, 7, 0))
    for x, z in ((-.33, .72), (.33, .64)):
        for d in (-.06, .06):
            b.box((x + d, 0, z - .15), (.008, .008, .30), "gold_dark")
        b.cyl((x, 0, z - .31), .08, .03, "gold", r2=.12)
    b.cyl((.33, 0, .36), .045, .05, "gold")

def prop_crate(b):
    b.box((0, 0, .30), (.60, .60, .60), "wood_light")
    for z in (.05, .55):
        for y in (-.30, .30):
            b.box((0, y, z), (.64, .04, .10), "wood_dark")
        for x in (-.30, .30):
            b.box((x, 0, z), (.04, .64, .10), "wood_dark")

def prop_barrel(b):
    b.cyl((0, 0, .20), .25, .40, "wood", r2=.31)
    b.cyl((0, 0, .60), .31, .40, "wood", r2=.25)
    for z, r in ((.12, .275), (.40, .32), (.68, .275)):
        b.cyl((0, 0, z), r, .05, "steel_dark")
    b.cyl((0, 0, .803), .21, .01, "wood_light")

def prop_door(b):
    b.box((0, 0, 1.45), (2.4, .10, 2.9), "wood_dark")
    for i in range(6):
        b.box((-.95 + i * .38, -.07, 1.42), (.34, .06, 2.78), "wood")
    for z in (.55, 2.25):
        b.box((0, -.11, z), (2.3, .04, .14), "steel_dark")
    for x in (-.14, .14):
        b.cyl((x, -.14, 1.35), .07, .05, "gold", rot=(90, 0, 0))
    for x in (-1.30, 1.30):
        b.box((x, -.05, 1.55), (.26, .34, 3.1), "stone_dark")
    b.box((0, -.05, 3.12), (2.9, .36, .30), "stone_dark")

def _banner(b, field, trim):
    b.cyl((0, -.06, 0), .03, 1.24, "gold_dark", sides=6, rot=(0, 90, 0))
    b.box((0, -.06, -.95), (1.04, .03, 1.86), field)
    for x in (-.49, .49):
        b.box((x, -.07, -.95), (.06, .035, 1.86), trim)
    b.box((0, -.07, -1.85), (1.04, .035, .07), trim)
    for x in (-.35, 0, .35):
        b.box((x, -.06, -1.98), (.24, .03, .24), field, rot=(0, 180, 0), top=.05)

def prop_banner_aurelia(b):                       # Aurelian Empire: a crown
    _banner(b, "crimson", "gold")
    b.box((0, -.09, -1.05), (.56, .03, .16), "gold")
    for x in (-.22, 0, .22):
        b.box((x, -.09, -.86), (.13, .03, .24), "gold", top=.2)
        b.box((x, -.10, -.70), (.07, .03, .07), "flame_core", rot=(0, 45, 0))

def prop_banner_frostmark(b):                     # Frostmark: a snowflake
    _banner(b, "frost", "ermine")
    for a in (0, 60, 120):
        b.box((0, -.088 - a / 20000, -.90), (.07, .03, .72), "ermine", rot=(0, a, 0))
    for a in range(6):
        t = math.radians(a * 60)
        b.box((math.sin(t) * .25, -.103, -.90 + math.cos(t) * .25), (.18, .03, .05), "ice", rot=(0, a * 60, 0))

def prop_banner_veshara(b):                       # Veshara: a desert sun
    _banner(b, "orange", "teal")
    for a in range(8):
        t = math.radians(a * 45)
        b.box((math.sin(t) * .30, -.09, -.90 + math.cos(t) * .30), (.10, .03, .16), "star",
              rot=(0, a * 45, 0), top=.2)
    b.cyl((0, -.09, -.90), .19, .04, "star", rot=(90, 0, 0), sides=12)

def prop_banner_tidewick(b):                      # Tidewick: a scallop shell
    _banner(b, "teal_dark", "shell")
    for i, a in enumerate((-50, -25, 0, 25, 50)):
        t = math.radians(a)
        b.box((math.sin(t) * .20, -.09 - .002 * i, -1.06 + math.cos(t) * .22), (.05, .03, .42),
              "shell" if i % 2 == 0 else "ermine", rot=(0, a, 0), top=3.2)
    b.box((0, -.10, -1.10), (.24, .03, .08), "shell")

# Hats are modelled in place on a character's head, so the game can hang them on the "head" bone.
def prop_hat_straw(b):
    b.cyl((0, 0, 1.46), .46, .05, "sand", sides=12)
    b.cyl((0, 0, 1.56), .27, .20, "sand", sides=10, r2=.22)
    b.cyl((0, 0, 1.51), .28, .06, "crimson", sides=10, r2=.27)

def prop_hat_feather(b):
    b.box((0, 0, 1.50), (.52, .50, .13), "teal", top=.86)
    b.box((0, -.27, 1.46), (.34, .16, .035), "teal_dark")
    b.box((0, 0, 1.45), (.53, .51, .04), "teal_dark")
    b.box((-.25, .06, 1.68), (.03, .12, .36), "plume", rot=(-26, -8, 0))

def prop_hat_jester(b):
    b.box((0, 0, 1.47), (.53, .51, .10), "star")
    b.box((0, 0, 1.55), (.44, .42, .12), "crimson")
    for x, c in ((-1, "crimson"), (1, "robe")):
        b.box((.20 * x, 0, 1.68), (.26, .26, .24), c, rot=(0, 32 * x, 0), top=.7)
        b.box((.39 * x, 0, 1.74), (.17, .17, .22), c, rot=(0, 82 * x, 0), top=.5)
        b.cyl((.52 * x, 0, 1.70), .055, .09, "gold", sides=8)
    b.box((0, .06, 1.72), (.22, .22, .26), "star", top=.4)
    b.cyl((0, .06, 1.88), .055, .09, "gold", sides=8)

def prop_hat_wizard(b):
    b.cyl((0, 0, 1.45), .44, .05, "teal_dark", sides=8, rot=(0, 0, 22.5))
    b.box((0, 0, 1.55), (.44, .42, .18), "teal", top=.82)
    b.box((0, 0, 1.50), (.46, .44, .05), "star")
    b.box((.02, .03, 1.71), (.30, .30, .18), "teal", rot=(-8, 6, 0), top=.75)
    b.box((.06, .09, 1.86), (.19, .19, .16), "teal", rot=(-22, 16, 0), top=.6)
    b.box((-.08, -.215, 1.59), (.07, .02, .07), "star", rot=(0, 45, 0))

def prop_hat_crown(b):
    b.box((0, 0, 1.47), (.51, .49, .10), "gold")
    for x, y in ((-.21, -.21), (0, -.21), (.21, -.21), (-.21, .21), (0, .21), (.21, .21), (-.21, 0), (.21, 0)):
        b.box((x, y, 1.57), (.09, .08, .13), "gold", top=.35)
    for x, c in ((-.15, "magic"), (0, "plume"), (.15, "magic")):
        b.box((x, -.25, 1.47), (.05, .02, .05), c, rot=(0, 45, 0))

def prop_goose(b):
    b.box((0, .04, .30), (.24, .42, .22), "white", bevel=.04)
    b.box((0, .28, .37), (.14, .14, .10), "white", rot=(25, 0, 0))
    for x in (-.13, .13):
        b.box((x, .08, .32), (.04, .30, .14), "grey_hair")
        b.box((x * .5, .02, .10), (.035, .035, .20), "orange")
        b.box((x * .5, -.03, .015), (.10, .14, .03), "orange")
    b.box((0, -.15, .52), (.10, .10, .36), "white")
    b.box((0, -.18, .73), (.13, .17, .12), "white", bevel=.02)
    b.box((0, -.30, .715), (.07, .11, .045), "orange")
    for x in (-.068, .068):
        b.box((x, -.21, .755), (.01, .03, .03), "ink")

PROPS = {n[5:]: f for n, f in list(globals().items()) if n.startswith("prop_")}

# ---------------------------------------------------------------------- hall
W, D, H = 16.0, 12.0, 4.4     # width (x), depth (y), wall height. Door at -Y, dais at +Y.
DAIS_Z = .40

def shell_floor(b):
    b.box((0, 0, -.05), (W, D, .10), "mortar", bevel=0)
    t = 1.0
    for i in range(int(W / t)):
        for j in range(int(D / t)):
            c = ("stone", "stone_light", "stone", "stone_dark")[(i * 5 + j * 3 + i * j) % 4]
            b.box((-W / 2 + (i + .5) * t, -D / 2 + (j + .5) * t, .0), (t - .035, t - .035, .03), c, bevel=0)
    b.box((0, -1.1, .025), (2.0, 8.4, .02), "rug", bevel=0)
    for x in (-.88, .88):
        b.box((x, -1.1, .032), (.09, 8.4, .02), "gold", bevel=0)
    b.box((0, 4.55, DAIS_Z / 2), (6.0, 2.9, DAIS_Z), "stone")
    b.box((0, 2.90, DAIS_Z / 4), (4.4, .50, DAIS_Z / 2), "stone_light")
    b.box((0, 4.55, DAIS_Z + .012), (3.0, 2.8, .02), "rug", bevel=0)

def shell_wall(b, length, seed, windows=()):
    """Runs along x, faces -Y. The outside is left open, so it vanishes seen from behind."""
    b.box((0, .1, H / 2), (length, .2, H), "stone", skip=(0, 1, 0))
    b.box((0, -.04, .22), (length, .10, .44), "stone_dark", bevel=0)
    b.box((0, -.04, H - .15), (length, .14, .30), "stone_dark", bevel=0)
    for k in range(int(length * 3)):                                      # a few raised bricks
        x = -length / 2 + .5 + (k * 2.399 + seed) % (length - 1)
        z = .7 + (k * 1.37 + seed * .7) % (H - 1.5)
        if any(abs(x - w) < 1.0 for w in windows):
            continue
        b.box((x, -.005, round(z / .28) * .28), (.46, .04, .22), "stone_light" if k % 3 else "stone_dark", bevel=0)
    for w in windows:
        b.box((w, -.02, 2.45), (1.10, .10, 2.0), "stone_dark")
        b.box((w, -.055, 2.45), (.84, .06, 1.72), "window", bevel=0, glow=True)
        b.box((w, -.10, 2.45), (.06, .04, 1.72), "slate")
        for z in (2.05, 2.75):
            b.box((w, -.10, z), (.84, .04, .06), "slate")
        b.box((w, -.10, 1.42), (1.30, .26, .10), "stone_light")

WALLS = {  # name: length, x, y, turn, windows
    "wall_back": (W, 0, D / 2, 0, (-7.0, 7.0)), "wall_front": (W, 0, -D / 2, 180, (-5, 5)),
    "wall_left": (D, -W / 2, 0, 90, (-4.2, 4.2)), "wall_right": (D, W / 2, 0, -90, (-4.2, 4.2)),
}
PLACE = [  # prop, x, y, z, turn in degrees (0 faces the door)
    ("desk", -4.6, 0, 0, 0), ("stool", -4.6, .85, 0, 0), ("ladder_board", -7.3, 0, 0, 90),
    ("crate", -7.3, -4.9, 0, 12), ("crate", -6.5, -5.3, 0, -8), ("barrel", -7.4, -4.0, 0, 0),
    ("chest", -7.2, 4.6, 0, 60),
    ("wizard_table", 4.8, .4, 0, 0), ("bookshelf", 7.7, 1.0, 0, -90), ("bookshelf", 7.7, -.7, 0, -90),
    ("scales", 6.6, 3.6, .6, -30), ("crate", 6.6, 3.6, 0, 20), ("barrel", 7.3, -4.9, 0, 0),
    ("throne", 0, 5.25, DAIS_Z, 0), ("lectern", 1.7, 3.75, DAIS_Z, 0),
    ("pillar", -3.7, 3.3, 0, 0), ("pillar", 3.7, 3.3, 0, 0),
    ("door", 0, -5.95, 0, 180),
    ("banner_frostmark", -5.55, 5.9, 3.7, 0), ("banner_aurelia", -2.0, 5.9, 3.9, 0),
    ("banner_veshara", 2.0, 5.9, 3.9, 0), ("banner_tidewick", 5.55, 5.9, 3.7, 0),
    ("torch", -3.35, 5.93, 2.2, 0), ("torch", 3.35, 5.93, 2.2, 0),
    ("torch", -7.93, 2.4, 2.2, 90), ("torch", -7.93, -2.4, 2.2, 90),
    ("torch", 7.93, 2.6, 2.2, -90), ("torch", 7.93, -2.4, 2.2, -90),
    ("torch", -2.2, -5.93, 2.2, 180), ("torch", 2.2, -5.93, 2.2, 180),
]
SPOTS = {  # name: x, y, z, turn. Where the game puts people and effects.
    "SPOT_player_start": (0, -4.4, 0, 180), "SPOT_desk": (-4.6, .75, 0, 0),
    "SPOT_client": (-4.6, -1.0, 0, 180), "SPOT_wizard": (4.8, 1.7, 0, 0),
    "SPOT_projection": (4.8, .4, 1.2, 0), "SPOT_minister": (1.7, 4.3, DAIS_Z, 0),
    "SPOT_king": (0, 4.4, DAIS_Z, 0), "SPOT_judgement": (0, 1.2, 0, 180),
    "SPOT_guard_a": (-2.4, 4.0, DAIS_Z, 0), "SPOT_guard_b": (2.55, 4.5, DAIS_Z, 0),
    "SPOT_door": (0, -5.2, 0, 180),
}
SOLID = {"desk": (1.9, .85, .8), "stool": (.4, .4, .48), "ladder_board": (2.45, .4, 2.8),
         "crate": (.66, .66, .62), "barrel": (.62, .62, .82), "chest": (.84, .56, .8),
         "wizard_table": (1.6, 1.6, .9), "bookshelf": (1.56, .4, 2.2), "throne": (.95, .8, 2.0),
         "lectern": (.72, .52, 1.2), "pillar": (.8, .8, 4.0)}

def turn(ob, x, y, z, deg):
    ob.location = (x, y, z)
    ob.rotation_euler = (0, 0, math.radians(deg))

def place_spots(spots, coll):
    for name, (x, y, z, deg) in spots.items():
        e = bpy.data.objects.new(name, None)
        e.empty_display_type, e.empty_display_size = "SINGLE_ARROW", .5
        coll.objects.link(e)
        turn(e, x, y, z, deg)

def make_hall(coll, solid_coll, meshes):
    b = Blocks("floor"); shell_floor(b); b.build(coll)
    for i, (name, (length, x, y, deg, win)) in enumerate(WALLS.items()):
        b = Blocks(name)
        shell_wall(b, length, i * 1.3, win)
        turn(b.build(coll), x, y, 0, deg)
    for i, (prop, x, y, z, deg) in enumerate(PLACE):
        ob = bpy.data.objects.new(f"{prop}_{i:02d}", meshes[prop])         # shares the prop's mesh
        coll.objects.link(ob)
        turn(ob, x, y, z, deg)
    place_spots(SPOTS, coll)
    c = Blocks("collision")
    c.box((0, 0, -.25), (W, D, .5 + .03), "stone", bevel=0)
    c.box((0, 4.55, DAIS_Z / 2), (6.0, 2.9, DAIS_Z), "stone", bevel=0)
    c.box((0, 2.90, DAIS_Z / 4), (4.4, .50, DAIS_Z / 2), "stone", bevel=0)
    for length, x, y, deg, _ in WALLS.values():
        t = math.radians(deg)
        c.box((x - math.sin(t) * .2, y + math.cos(t) * .2, H / 2), (length + .8, .5, H), "stone",
              rot=(0, 0, deg), bevel=0)
    for prop, x, y, z, deg in PLACE:
        if prop in SOLID:
            sx, sy, sz = SOLID[prop]
            c.box((x, y, z + sz / 2), (sx, sy, sz), "stone", rot=(0, 0, deg), bevel=0)
    c.build(solid_coll).display_type = "WIRE"

# ---------------------------------------------------------------------- town
# Same rules as props: pieces face -Y, sit on z = 0. The trading house is north (+Y), the gate south.
STRAIGHT = dict(bevel=0)

def piece_house(b, w=4.6, d=4.0, h=2.9, wall="plaster", roof="roof_red", door=-.9):
    b.box((0, 0, .15), (w + .12, d + .12, .30), "stone_dark", **STRAIGHT)
    b.box((0, 0, h / 2 + .1), (w, d, h), wall, **STRAIGHT)
    for x in (-w / 2, w / 2):                                             # timber frame
        for y in (-d / 2, d / 2):
            b.box((x, y, h / 2 + .1), (.20, .20, h), "wood_dark", **STRAIGHT)
    for y in (-d / 2 - .03, d / 2 + .03):
        for z in (h * .56, h + .02):
            b.box((0, y, z), (w, .08, .14), "wood_dark", **STRAIGHT)
    b.prism((0, 0, h + .08), (w + .7, d + .9, 1.9), roof)
    b.prism((0, 0, h + .10), (w + .76, d * .80, 1.55), wall)
    b.box((w * .28, d * .18, h + 1.5), (.5, .5, 1.5), "stone", **STRAIGHT)   # chimney
    b.box((w * .28, d * .18, h + 2.28), (.62, .62, .14), "stone_dark", **STRAIGHT)
    f = -d / 2
    b.box((door, f - .03, .98), (1.06, .10, 1.86), "wood_dark", **STRAIGHT)
    b.box((door, f - .07, .95), (.86, .08, 1.72), "wood", **STRAIGHT)
    b.box((door + .28, f - .13, .95), (.07, .06, .07), "gold", **STRAIGHT)
    b.box((door, f - .30, .08), (1.2, .5, .16), "stone", **STRAIGHT)
    for x, z in ((-door, 1.02), (-door, 2.32), (door, 2.32)):
        b.box((x, f - .03, z), (.92, .10, .84), "wood_dark", **STRAIGHT)
        b.box((x, f - .06, z), (.74, .08, .66), "window", glow=True, **STRAIGHT)
        b.box((x, f - .09, z), (.06, .06, .66), "wood_dark", **STRAIGHT)
        b.box((x, f - .09, z), (.74, .06, .06), "wood_dark", **STRAIGHT)
    b.box((-door, f - .20, .54), (.96, .26, .18), "wood", **STRAIGHT)       # flower box
    for i in range(5):
        b.box((-door - .36 + i * .18, f - .20, .69), (.13, .16, .15), ("blossom", "leaf", "star")[i % 3], **STRAIGHT)

def piece_trading_house(b):
    w, d, h = 13.0, 6.0, 6.2
    b.box((0, 0, h / 2), (w, d, h), "stone", **STRAIGHT)
    b.box((0, 0, .35), (w + .3, d + .3, .70), "stone_dark", **STRAIGHT)
    b.box((0, 0, h), (w + .6, d + .6, .40), "stone_light", **STRAIGHT)
    b.prism((0, 0, h + .2), (w + .5, d + .5, 2.2), "roof_blue")
    f = -d / 2
    for i, z in enumerate((.10, .20, .30)):                                # low, wide steps
        b.box((0, f - 1.55 + i * .28, z / 2), (6.6 - i * .4, 1.9 - i * .5, z), "stone_light", **STRAIGHT)
    for x in (-2.9, -1.9, 1.9, 2.9):                                      # columns and pediment
        b.cyl((x, f - .95, 2.55), .24, 4.3, "stone_light", r2=.21)
        b.box((x, f - .95, .45), (.62, .62, .26), "stone_dark", **STRAIGHT)
        b.box((x, f - .95, 4.72), (.62, .62, .20), "stone_dark", **STRAIGHT)
    b.box((0, f - .72, 5.02), (6.9, 1.5, .42), "stone_light", **STRAIGHT)
    b.prism((0, f - .72, 5.23), (1.5, 6.9, 1.5), "stone_light", turn=90)
    b.prism((0, f - .74, 5.33), (1.56, 5.3, 1.1), "crimson", turn=90)
    b.cyl((0, f - 1.54, 5.75), .36, .08, "gold", sides=12, rot=(90, 0, 0))
    b.box((0, f - 1.60, 5.75), (.30, .06, .30), "crimson", rot=(0, 45, 0), **STRAIGHT)
    d2 = Blocks("door"); prop_door(d2); b.merge(d2, (0, f - .02, .30), 0, .92)
    for x in (-4.9, 4.9):
        for z in (1.9, 4.4):
            b.box((x, f - .04, z), (1.36, .12, 1.7), "stone_dark", **STRAIGHT)
            b.box((x, f - .08, z), (1.08, .10, 1.42), "window", glow=True, **STRAIGHT)
            b.box((x, f - .13, z), (.07, .06, 1.42), "slate", **STRAIGHT)
            b.box((x, f - .13, z), (1.08, .06, .07), "slate", **STRAIGHT)
    for x, make in ((-3.75, prop_banner_aurelia), (3.75, prop_banner_aurelia)):
        n = Blocks("n"); make(n); b.merge(n, (x, f - .06, 4.7), 0, .85)

def piece_stall(b, a="crimson", c="ermine"):
    b.box((0, 0, .45), (2.2, .80, .90), "wood", **STRAIGHT)
    b.box((0, 0, .93), (2.36, .94, .08), "wood_light", **STRAIGHT)
    for i in range(6):
        b.box((-.92 + i * .368, -.42, .45), (.33, .05, .80), "wood_light" if i % 2 else "wood", **STRAIGHT)
    for x in (-1.1, 1.1):
        b.box((x, -.42, 1.15), (.09, .09, 2.3), "wood_dark", **STRAIGHT)
        b.box((x, .55, 1.30), (.09, .09, 2.6), "wood_dark", **STRAIGHT)
    for i in range(6):                                                    # striped awning
        x = -1.05 + i * .42
        b.box((x, .02, 2.48), (.42, 1.45, .06), a if i % 2 else c, rot=(15, 0, 0), **STRAIGHT)
        b.box((x, -.70, 2.20), (.42, .04, .20), a if i % 2 else c, **STRAIGHT)

def goods_hats(b):
    for x, make in ((-.66, prop_hat_straw), (0, prop_hat_feather), (.66, prop_hat_jester)):
        h = Blocks("h"); make(h)
        b.cyl((x, 0, 1.03), .13, .14, "wood_dark", r2=.10)
        b.merge(h, (x, 0, .97 - 1.38 * .62 + .12), 0, .62)

def goods_cloth(b):
    for i, c in enumerate(("crimson", "frost", "star", "robe", "teal", "blossom")):
        b.cyl((-.78 + i * .31, 0, 1.08), .13, .62, c, rot=(90, 0, 0))
        b.cyl((-.78 + i * .31, 0, 1.08), .04, .64, "wood_dark", rot=(90, 0, 0), sides=6)

def goods_pies(b):
    for i in range(7):
        x, y, z = -.72 + (i % 4) * .48, -.16 if i < 4 else .18, 1.02
        b.cyl((x, y, z), .15, .10, "wood_light", r2=.19)
        b.cyl((x, y, z + .07), .19, .05, "sand", r2=.12)
        b.box((x, y, z + .11), (.05, .05, .03), "crimson", **STRAIGHT)

def piece_sign(b, icon):
    b.box((0, 0, 1.4), (.12, .12, 2.8), "wood_dark", **STRAIGHT)
    b.box((.42, 0, 2.66), (.90, .08, .08), "wood_dark", **STRAIGHT)
    b.box((.50, 0, 2.16), (.80, .07, .70), "wood_light", **STRAIGHT)
    b.box((.50, 0, 2.16), (.70, .09, .60), "parchment", **STRAIGHT)
    for y in (-.06, .06):
        if icon == "hat":
            b.box((.50, y, 2.06), (.50, .03, .07), "crimson", **STRAIGHT)
            b.box((.50, y, 2.19), (.28, .03, .22), "crimson", **STRAIGHT)
        elif icon == "cloth":
            for i, c in enumerate(("crimson", "frost", "star")):
                b.box((.32 + i * .18, y, 2.16), (.14, .03, .40), c, **STRAIGHT)
        elif icon == "pie":
            b.box((.50, y, 2.08), (.44, .03, .14), "wood_light", **STRAIGHT)
            b.box((.50, y, 2.19), (.50, .03, .10), "orange", **STRAIGHT)
        else:                                                             # goose
            b.box((.46, y, 2.10), (.34, .03, .18), "white", **STRAIGHT)
            b.box((.63, y, 2.24), (.08, .03, .24), "white", **STRAIGHT)
            b.box((.70, y, 2.33), (.10, .03, .05), "orange", **STRAIGHT)

def piece_fountain(b):
    b.cyl((0, 0, .06), 2.1, .12, "stone_dark", sides=12)
    b.cyl((0, 0, .32), 1.75, .52, "stone", sides=12)
    b.cyl((0, 0, .585), 1.52, .02, "water", sides=12)
    b.cyl((0, 0, .85), .26, 1.1, "stone_light", r2=.20)
    b.cyl((0, 0, 1.46), .30, .22, "stone", r2=.78, sides=10)
    b.cyl((0, 0, 1.575), .68, .02, "water", sides=10)
    b.cyl((0, 0, 1.75), .12, .40, "stone_light")
    b.cyl((0, 0, 2.05), .30, .08, "gold", sides=12, rot=(90, 0, 25))        # a coin, of course
    b.cyl((0, 0, 2.05), .20, .11, "gold_dark", sides=12, rot=(90, 0, 25))
    for a in range(6):
        t = math.radians(a * 60)
        b.box((math.cos(t) * .80, math.sin(t) * .80, 1.08), (.07, .07, .95), "foam", rot=(0, 0, a * 60), top=.6, **STRAIGHT)

def piece_tree(b, s=1.0, c="leaf", d="leaf_dark"):
    b.box((0, 0, .7 * s), (.30 * s, .30 * s, 1.4 * s), "wood_dark", **STRAIGHT)
    b.box((0, 0, 1.9 * s), (1.7 * s, 1.7 * s, 1.3 * s), c, bevel=.12)
    b.box((.12 * s, -.08 * s, 2.75 * s), (1.15 * s, 1.15 * s, .9 * s), d, bevel=.10)
    b.box((-.62 * s, .42 * s, 1.55 * s), (.8 * s, .8 * s, .7 * s), d, bevel=.08)

def piece_pine(b, s=1.0):
    b.box((0, 0, .4 * s), (.26 * s, .26 * s, .8 * s), "wood_dark", **STRAIGHT)
    for i, (r, z) in enumerate(((1.05, 1.15), (.82, 1.95), (.55, 2.7))):
        b.cyl((0, 0, z * s), r * s, 1.2 * s, "leaf_dark" if i % 2 else "leaf", sides=7, r2=.08 * s, rot=(0, 0, i * 20))

def piece_lamp(b):
    b.box((0, 0, .10), (.34, .34, .20), "stone_dark", **STRAIGHT)
    b.box((0, 0, 1.35), (.09, .09, 2.5), "steel_dark", **STRAIGHT)
    b.box((0, 0, 2.75), (.26, .26, .34), "flame_core", glow=True, **STRAIGHT)
    b.box((0, 0, 2.97), (.36, .36, .10), "steel_dark", top=.4, **STRAIGHT)

def piece_fence(b, n=3):
    for i in range(n + 1):
        b.box((i - n / 2, 0, .42), (.12, .12, .84), "wood_dark", **STRAIGHT)
    for z in (.34, .66):
        b.box((0, 0, z), (n, .07, .10), "wood_light", **STRAIGHT)

def piece_cart(b):
    b.box((0, 0, .72), (1.1, 1.9, .10), "wood", **STRAIGHT)
    for x in (-.55, .55):
        b.box((x, 0, .92), (.07, 1.9, .34), "wood_light", **STRAIGHT)
        b.cyl((x * 1.22, .1, .48), .48, .10, "wood_dark", sides=10, rot=(0, 90, 0))
        b.cyl((x * 1.24, .1, .48), .12, .14, "gold_dark", sides=8, rot=(0, 90, 0))
        b.box((x * .8, -1.45, .70), (.07, 1.1, .07), "wood_dark", **STRAIGHT)
    for x, y, c in ((-.22, .45, "sand"), (.24, .5, "orange"), (-.05, -.15, "sand"), (.26, -.45, "crimson"), (-.28, -.6, "teal")):
        b.box((x, y, 1.02), (.44, .46, .50), c, bevel=.06, top=.8)

def piece_gate(b):
    for x in (-2.7, 2.7):
        b.cyl((x, 0, 2.3), 1.05, 4.6, "stone", sides=10)
        b.cyl((x, 0, 4.7), 1.22, .36, "stone_dark", sides=10)
        b.cyl((x, 0, 5.7), 1.30, 1.8, "roof_blue", sides=10, r2=0)
    b.box((0, 0, 4.0), (3.6, .9, 1.0), "stone", **STRAIGHT)
    b.box((0, 0, 4.6), (3.6, 1.1, .24), "stone_dark", **STRAIGHT)
    b.box((0, .48, 3.9), (.8, .06, .8), "crimson", **STRAIGHT)
    b.box((0, .52, 3.9), (.36, .06, .36), "gold", rot=(0, 45, 0), **STRAIGHT)
    for s in (-1, 1):
        b.box((s * 9.4, 0, 1.5), (11.6, .7, 3.0), "stone", **STRAIGHT)
        b.box((s * 9.4, 0, 3.05), (11.6, .9, .20), "stone_dark", **STRAIGHT)
        for i in range(8):
            b.box((s * (4.2 + i * 1.45), 0, 3.35), (.7, .8, .42), "stone", **STRAIGHT)

def piece_castle(b):
    """A far-off keep on the hill. Only ever seen from a distance."""
    b.box((0, 0, 6), (13, 6, 12), "stone_light", **STRAIGHT)
    for x, h, r in ((-8, 15, 2.4), (8, 17, 2.4), (-3, 20, 2.0), (3.6, 23, 2.2)):
        b.cyl((x, 0, h / 2), r, h, "stone_light", sides=8)
        b.cyl((x, 0, h + 2.4), r * 1.3, 4.8, "roof_blue", sides=8, r2=0)
        b.box((x, 0, h + 5.4), (.10, .10, 1.6), "gold_dark", **STRAIGHT)
        b.box((x + .7, 0, h + 5.8), (1.3, .08, .7), "crimson", **STRAIGHT)

# ---------------------------------------------------------------------- the city of Aurelia
# Cream terraces with slate mansards round the square, then tiers of rooftops climbing to a cathedral.
# Everything past the terraces is one "city" mesh: never walked on, casts no shadow, cheap to draw.
def rnd(seed):
    """The same 'random' number from 0 to 1 every time."""
    return (math.sin(seed * 127.1 + 11.7) * 43758.5453) % 1

def pick(options, seed):
    return options[int(rnd(seed) * len(options)) % len(options)]

WALLS_CITY = ("plaster", "ermine", "stone_light", "plaster_warm", "plaster", "sand", "shell")
ROOFS_CITY = ("roof_blue", "steel_dark", "roof_blue", "roof_red", "roof_red", "roof_dark")

def piece_townhouse(b, w=4.0, d=4.0, floors=3, wall="plaster", roof="roof_blue", seed=1, shop=None):
    """A tall Paris-style terrace house, for close up."""
    f, fh = -d / 2, 2.35
    h = .3 + floors * fh
    b.box((0, 0, h / 2), (w, d, h), wall, **STRAIGHT)
    b.box((0, 0, .2), (w + .06, d + .10, .4), "stone", **STRAIGHT)
    n = max(2, round(w / 1.35))
    shutter = pick(("frost", "teal", "leaf_dark", "crimson_dark", "book_a"), seed + 3)
    for fl in range(floors):
        z = .3 + fl * fh
        b.box((0, f - .03, z + fh - .06), (w + .04, .16, .12), "stone_light", **STRAIGHT)
        for i in range(n):
            x = (i + .5) / n * w - w / 2
            if fl == 0:
                continue
            b.quad((x, f - .012, z + 1.12), .74, 1.42, "stone_light")
            b.quad((x, f - .022, z + 1.12), .56, 1.24, "window" if rnd(seed + fl * 5 + i) > .3 else "slate", glow=rnd(seed + fl * 5 + i) > .3)
            b.quad((x, f - .030, z + 1.12), .05, 1.24, "ermine")
            for s in (-1, 1):
                b.quad((x + s * .46, f - .03, z + 1.12), .22, 1.30, shutter)
            if fl == 1 or (fl == 2 and rnd(seed + 9) > .5):               # iron balcony, with flowers
                b.box((x, f - .20, z + .34), (.98, .36, .06), "stone", **STRAIGHT)
                b.quad((x, f - .37, z + .60), .98, .05, "slate")
                for k in range(6):
                    b.quad((x - .45 + k * .18, f - .37, z + .48), .035, .26, "slate")
                if rnd(seed + i + fl) > .4:
                    b.box((x, f - .30, z + .46), (.7, .14, .16), pick(("blossom", "crimson", "star"), seed + i), **STRAIGHT)
    door = (-.5 if rnd(seed + 1) > .5 else .5) * (w - w / n)
    b.quad((door, f - .06, 1.25), 1.05, 1.95, "stone_light")
    b.quad((door, f - .07, 1.20), .80, 1.75, pick(("crimson_dark", "teal_dark", "roof_blue", "wood"), seed + 2))
    sx, sw = -door * .55, w - w / n - .35                                   # shop window, some with an awning
    b.quad((sx, f - .06, 1.35), sw, 1.55, "wood_dark")
    b.quad((sx, f - .07, 1.42), sw - .18, 1.25, "window", glow=True)
    b.quad((sx, f - .08, 1.42), .06, 1.25, "wood_dark")
    if shop:
        for i in range(6):
            b.box((sx - sw / 2 + (i + .5) * sw / 6, f - .42, 2.28), (sw / 6, .90, .05), shop if i % 2 else "ermine", rot=(20, 0, 0), **STRAIGHT)
    b.box((0, 0, h + .06), (w + .22, d + .30, .20), "stone_light", **STRAIGHT)
    b.box((0, 0, h + .95), (w - .02, d + .06, 1.6), roof, top=.80, **STRAIGHT)  # mansard
    b.box((0, 0, h + 1.95), ((w - .02) * .80, (d + .06) * .80, .42), roof, top=.55, **STRAIGHT)
    for i in range(n):
        if n > 2 and i % 2 == seed % 2:
            continue
        x = ((i + .5) / n * w - w / 2) * .86
        b.box((x, f + .12, h + .80), (.72, .60, .95), "stone_light", **STRAIGHT)
        b.quad((x, f - .19, h + .80), .46, .66, "window", glow=True)
        b.prism((x, f + .16, h + 1.27), (.74, .84, .36), roof, turn=90)
    for s in (-1, 1):
        if rnd(seed + 20 + s) > .35:
            b.box((s * (w / 2 - .28), .5, h + 1.9), (.42, 1.1, 2.1), "stone", **STRAIGHT)
            for k in range(3):
                b.box((s * (w / 2 - .28), .16 + k * .34, h + 3.08), (.16, .16, .28), "roof_red", **STRAIGHT)

def far_house(b, x, y, z, deg, seed, w=None):
    """The same idea in a few dozen triangles, for the hillside."""
    w, d = w or 3.2 + rnd(seed) * 1.6, 3.8
    floors = 2 + int(rnd(seed + 1) * 2.4)
    h, f = .8 + floors * 2.1, -d / 2
    p = Blocks("p")
    p.box((0, 0, h / 2 - 1), (w, d, h + 2), pick(WALLS_CITY, seed + 2), **STRAIGHT)
    roof = pick(ROOFS_CITY, seed + 3)
    if roof in ("roof_blue", "steel_dark"):
        p.box((0, 0, h + .70), (w + .16, d + .20, 1.4), roof, top=.74, **STRAIGHT)
        p.box((0, f + .30, h + .62), (.7, .7, .8), "stone_light", **STRAIGHT)
        p.quad((0, f - .06, h + .62), .42, .5, "window", glow=True)
    elif rnd(seed + 4) > .5:
        p.prism((0, 0, h), (w + .4, d + .5, 2.0), roof)
    else:                                                                 # gable to the street
        p.prism((0, 0, h), (d + .5, w + .4, 2.3), roof, turn=90)
        p.prism((0, -.02, h), (d + .56, w * .80, 1.85), pick(WALLS_CITY, seed + 2), turn=90)
    n = 2 if w < 4 else 3
    for fl in range(floors):
        for i in range(n):
            lit = rnd(seed + fl * 3 + i * 7) > .45
            p.quad(((i + .5) / n * w - w / 2, f - .03, 1.5 + fl * 2.1), .62, 1.05, "window" if lit else "slate", glow=lit)
    if rnd(seed + 6) > .4:
        p.box((w * .3, .4, h + 1.2), (.5, .5, 1.9), "stone", **STRAIGHT)
    b.merge(p, (x, y, z), deg)

def piece_cathedral(b):
    """Front faces -Y. About 13 m wide and 19 m to the tip of the spires."""
    s = "stone_light"
    b.box((0, 8, 4.5), (7.4, 17, 9), s, **STRAIGHT)
    b.prism((0, 8, 9), (17.4, 8.0, 4.2), "roof_blue", turn=90)
    b.box((0, 11, 4.0), (15, 5, 8), s, **STRAIGHT)                           # the crossing
    b.prism((0, 11, 8), (15.4, 5.6, 3.4), "roof_blue")
    b.cyl((0, 11, 13.4), 1.2, 2.2, s, sides=8)
    b.cyl((0, 11, 17.7), 1.45, 6.6, "teal", sides=8, r2=0)
    b.cyl((0, 11, 21.3), .22, .5, "gold", sides=6)
    for x in (-4.4, 4.4):                                                 # twin towers
        b.box((x, .4, 6.6), (3.7, 3.9, 13.2), s, **STRAIGHT)
        for z in (4.4, 8.8, 13.2):
            b.box((x, .4, z), (4.1, 4.3, .34), "stone", **STRAIGHT)
        for z, hh in ((6.5, 2.9), (11.0, 3.1)):
            for dx in (-.72, .72):
                b.quad((x + dx, -1.57, z), .74, hh, "slate")
        b.cyl((x, .4, 16.7), 2.25, 6.6, "roof_blue", sides=4, r2=0, rot=(0, 0, 45))
        b.cyl((x, .4, 20.2), .16, .6, "gold", sides=6)
        for dx in (-1.7, 1.7):
            b.cyl((x + dx, -1.35, 14.3), .30, 1.9, s, sides=4, r2=0, rot=(0, 0, 45))
    b.box((0, -.6, 4.5), (5.2, 1.2, 9), s, **STRAIGHT)
    b.prism((0, -.6, 9), (1.3, 5.4, 2.6), s, turn=90)
    b.cyl((0, -1.22, 6.7), 1.65, .16, "stone", sides=16, rot=(90, 0, 0))    # rose window
    b.cyl((0, -1.29, 6.7), 1.35, .12, "window", sides=16, rot=(90, 0, 0), glow=True)
    for a in range(6):
        b.box((0, -1.37, 6.7), (.10, .06, 2.7), "frost", rot=(0, a * 30, 0), **STRAIGHT)
    for x, w, hh in ((0, 1.9, 3.5), (-4.4, 1.7, 3.0), (4.4, 1.7, 3.0)):
        y = -1.24 if x == 0 else -1.58
        b.quad((x, y, hh / 2), w, hh, "stone_dark")
        b.quad((x, y - .02, hh / 2 - .15), w - .5, hh - .35, "wood_dark")
    for y in (3.4, 6.2, 15.4):                                            # buttresses down the sides
        for x in (-1, 1):
            b.box((x * 4.9, y, 3.2), (.6, .7, 6.4), "stone", **STRAIGHT)
            b.box((x * 4.4, y, 6.6), (1.7, .4, .4), "stone", rot=(0, x * 38, 0), **STRAIGHT)

def piece_windmill(b):
    b.cyl((0, 0, 3.4), 2.3, 8.8, "plaster", sides=8, r2=1.55, rot=(0, 0, 22.5))
    b.cyl((0, 0, 3.3), 2.6, .3, "wood_dark", sides=8, rot=(0, 0, 22.5))
    b.cyl((0, 0, 8.7), 1.95, 2.0, "roof_red", sides=8, r2=.2, rot=(0, 0, 22.5))
    b.box((0, -1.6, 7.7), (.36, 1.3, .36), "wood_dark", **STRAIGHT)
    b.quad((0, -1.99, 5.4), .7, 1.0, "window", glow=True)

def piece_sails(b):
    """Built round the hub, so the game can spin it."""
    b.cyl((0, 0, 0), .34, .4, "gold_dark", sides=8, rot=(90, 0, 0))
    for a in range(4):
        p = Blocks("p")
        p.box((0, 0, 2.5), (.16, .14, 5.0), "wood_dark", **STRAIGHT)
        p.box((.52, .02, 3.1), (.90, .05, 3.5), "ermine", **STRAIGHT)
        for z in (1.8, 2.9, 4.0):
            p.box((.52, -.03, z), (.96, .05, .08), "wood", **STRAIGHT)
        m = Matrix.Rotation(math.radians(a * 90 + 20), 4, "Y")
        p.v = [m @ v for v in p.v]
        b.merge(p)

def piece_plane_tree(b, s=1.0):
    b.cyl((0, 0, 1.2 * s), .16 * s, 2.4 * s, "wood", sides=6)
    b.box((0, 0, 3.0 * s), (1.7 * s, 1.7 * s, 1.5 * s), "leaf", bevel=.16)
    b.box((.1 * s, 0, 3.9 * s), (1.15 * s, 1.15 * s, .7 * s), "leaf_dark", bevel=.12)

def piece_poplar(b, s=1.0):
    b.cyl((0, 0, .5 * s), .12 * s, 1.0 * s, "wood_dark", sides=5)
    b.cyl((0, 0, 1.9 * s), .30 * s, 2.0 * s, "leaf_dark", sides=6, r2=.62 * s)
    b.cyl((0, 0, 4.5 * s), .62 * s, 3.2 * s, "leaf_dark", sides=6, r2=0)

def piece_cafe(b):
    b.cyl((0, 0, .74), .46, .06, "ermine", sides=10)
    b.cyl((0, 0, .37), .05, .74, "slate", sides=6)
    b.cyl((0, 0, 1.5), .03, 1.6, "wood_dark", sides=5)
    b.cyl((0, 0, 2.35), 1.15, .45, "crimson", sides=8, r2=.05)
    b.cyl((0, 0, 2.10), 1.17, .08, "ermine", sides=8)
    b.cyl((.18, .1, .82), .05, .10, "ermine", sides=6)
    b.cyl((-.16, -.1, .80), .13, .05, "sand", sides=7)
    for a in (30, 150, 270):
        t = math.radians(a)
        x, y = math.cos(t) * .86, math.sin(t) * .86
        b.box((x, y, .42), (.38, .38, .06), "teal", rot=(0, 0, a), **STRAIGHT)
        b.box((x + math.cos(t) * .17, y + math.sin(t) * .17, .68), (.05, .36, .46), "teal", rot=(0, 0, a), **STRAIGHT)
        b.cyl((x, y, .20), .04, .40, "slate", sides=5)

def piece_planter(b, w=2.0):
    b.box((0, 0, .22), (w, .6, .44), "stone", **STRAIGHT)
    b.box((0, 0, .56), (w - .16, .46, .36), "leaf_dark", **STRAIGHT)
    for i in range(int(w / .3)):
        b.box((-w / 2 + .25 + i * .3, (-.1, .1)[i % 2], .78), (.16, .16, .14), ("blossom", "star", "crimson", "ermine")[i % 4], **STRAIGHT)

def bunting(b, start, end, sag=.8, n=12):
    a, z = Vector(start), Vector(end)
    turn_z = math.degrees(math.atan2(z.y - a.y, z.x - a.x))
    for i in range(n):
        t = (i + .5) / n
        p = a.lerp(z, t)
        p.z -= sag * 4 * t * (1 - t)
        w = (z - a).length / n
        b.box(p, (w * 1.03, .02, .03), "wood_dark", rot=(0, 0, turn_z), **STRAIGHT)
        b.box((p.x, p.y, p.z - .19), (w * .62, .02, .34), ("crimson", "star", "teal", "ermine")[i % 4], rot=(180, 0, turn_z), top=.08, **STRAIGHT)

def piece_boat(b, c="crimson"):
    b.box((0, 0, .15), (1.5, 4.6, .7), "wood_dark", rot=(180, 0, 0), top=.8, **STRAIGHT)
    b.box((0, 0, .54), (1.6, 4.8, .10), "wood_light", **STRAIGHT)
    b.cyl((0, .3, 2.6), .07, 4.2, "wood", sides=6)
    b.box((0, .24, 3.0), (2.5, .06, 2.0), c, top=.75, **STRAIGHT)
    b.box((0, .20, 3.0), (.5, .06, 2.0), "ermine", **STRAIGHT)
    for x, y in ((-.3, -1.4), (.35, -1.2), (0, 1.6)):
        b.box((x, y, .86), (.55, .55, .55), pick(("sand", "orange", "wood_light"), x + y), **STRAIGHT)

RIVER = (-32.0, -18.0)        # south and north banks
WATER_Z = -1.5
HILL = (-7.0, 63.0)
TIERS = [(41, 6.0), (31.5, 11.5), (22, 17.0), (13, 22.5)]                     # radius, height

def piece_bridge(b):
    south, north = RIVER
    mid, length = (south + north) / 2, north - south + 3
    b.box((0, mid, -.23), (4.9, length, .42), "stone", **STRAIGHT)
    b.box((0, mid, -.01), (4.0, length + 1, .06), "path", **STRAIGHT)
    for i in range(52):
        b.box((-1.55 + (i * 1.7 % 3.1), south - 1.2 + i * .32, .022), (.55, .38, .03), "path_light" if i % 3 else "stone_light", rot=(0, 0, i * 31 % 30 - 15), **STRAIGHT)
    for y in (south + 3.5, mid, north - 3.5):
        b.box((0, y, -1.6), (5.2, 1.3, 2.6), "stone_dark", **STRAIGHT)
        for x in (-2.6, 2.6):
            b.cyl((x, y, -1.4), .65, 2.2, "stone_dark", sides=8)
        for s in (-1, 1):                                                 # stepped arches
            b.box((0, y + s * .95, -.62), (4.9, .7, .5), "stone", **STRAIGHT)
            b.box((0, y + s * 1.5, -.50), (4.9, .6, .22), "stone", **STRAIGHT)
    for x in (-2.25, 2.25):
        b.box((x, mid, .40), (.34, length, .84), "stone_light", **STRAIGHT)
        b.box((x, mid, .86), (.48, length, .12), "stone", **STRAIGHT)
        for y in (south + .2, south + 4.8, north - 4.8, north - .2):
            b.box((x, y, .62), (.62, .62, 1.24), "stone", **STRAIGHT)
            lamp = Blocks("l"); piece_lamp(lamp); b.merge(lamp, (x, y, 1.15), 0, .62)

def town_ground(b):
    south, north = RIVER
    b.box((0, north + 100, -1.55), (360, 200, 3.0), "grass", **STRAIGHT)      # north and south banks
    b.box((0, south - 90, -1.55), (360, 180, 3.0), "grass", **STRAIGHT)
    for y in (north + .25, south - .25):                                  # quays
        b.box((0, y, -1.0), (300, .9, 2.2), "stone", **STRAIGHT)
        b.box((0, y, .10), (300, 1.1, .14), "stone_light", **STRAIGHT)
    b.box((0, north + 2.0, -.03), (60, 2.4, .08), "path", **STRAIGHT)
    b.box((0, -.6, -.03), (29.4, 26.4, .08), "path", **STRAIGHT)              # the whole square is paved
    b.box((0, 24, -.04), (60, 26, .07), "stone", **STRAIGHT)
    b.box((0, -15.4, -.02), (4.4, 6.0, .08), "path", **STRAIGHT)              # through the gate
    for i in range(560):                                                  # cobbles, scattered but repeatable
        a, r = i * 2.39996, 17.5 * math.sqrt((i + .5) / 560)
        x, y = math.cos(a) * r, 1 + math.sin(a) * r
        if r > 2.2 and abs(x) < 14 and -13 < y < 9.6:
            b.flat((x, y, .018 + (i % 5) * .001), .60, .44, ("path_light", "stone_light", "stone", "path_light")[i % 4], i * 47 % 90)
    b.cyl((0, 1, .005), 3.1, .05, "stone_light", sides=20)
    for i in range(16):
        a = math.radians(i * 22.5)
        b.flat((math.cos(a) * 2.65, 1 + math.sin(a) * 2.65, .036), .42, .42, "crimson" if i % 2 else "star", i * 22.5 + 45)
    for x, y, w, d in ((-7.8, -4.6, 3.6, 3.6), (-9.0, -10.4, 7.4, 3.2), (9.4, -10.2, 6.4, 3.2), (-5.6, 8.2, 1.9, 1.9), (5.8, 8.0, 1.9, 1.9)):
        b.box((x, y, .02), (w + .3, d + .3, .10), "stone_light", **STRAIGHT)  # lawns with a kerb
        b.box((x, y, .04), (w, d, .10), "grass", **STRAIGHT)
        for i in range(int(w * d * .7)):
            b.box((x + (rnd(i + x) - .5) * (w - .3), y + (rnd(i * 3 + y) - .5) * (d - .3), .12), (.18, .18, .14),
                  ("grass_dark", "leaf", "star", "blossom", "grass_dark")[i % 5], top=.4, **STRAIGHT)

def make_city(b):
    """The view in every direction."""
    cx, cy = HILL
    low = 0
    for k, (r, h) in enumerate(TIERS):
        b.cyl((cx, cy, h / 2 - .3), r + .5, h, "stone_dark" if k % 2 else "stone", sides=28, r2=r)
        b.cyl((cx, cy, h - .1), r + .25, .35, "stone_light", sides=28)
        b.cyl((cx, cy, h + .06), r - .6, .16, "grass", sides=28)
        if k < 3:                                                         # a ring of houses facing out
            ring, a, i = r - 3.0, math.radians(172), 0
            while a < math.radians(368):
                w = 3.3 + rnd(i * 3 + k * 50) * 1.7
                if not (k == 0 and abs(math.degrees(a) - 291) < 5):        # room for the near windmill
                    far_house(b, cx + math.cos(a) * ring, cy + math.sin(a) * ring, h, math.degrees(a) + 90, i + k * 50, w)
                a += (w + (.25 if i % 5 else 1.5)) / ring
                i += 1
            for i in range(9):
                a = math.radians(185 + i * 21 + k * 6)
                t = Blocks("t"); piece_poplar(t, .9 + rnd(i) * .4)
                b.merge(t, (cx + math.cos(a) * (r - .9), cy + math.sin(a) * (r - .9), h))
        for i in range(12):                                               # greenery down the walls
            a = math.radians(190 + i * 15 + k * 4)
            b.box((cx + math.cos(a) * (r + .5), cy + math.sin(a) * (r + .5), low + .5 + rnd(i + k) * 1.2), (1.8, 1.8, 1.7 + rnd(i) * 1.6), ("leaf", "leaf_dark")[i % 2], rot=(0, 0, i * 20), **STRAIGHT)
        low = h
    c = Blocks("c"); piece_cathedral(c); b.merge(c, (cx, cy - 6, 22.5), 0, 1.0)
    for x in (-9.5, 9.5):
        t = Blocks("t"); piece_plane_tree(t, 1.2); b.merge(t, (cx + x, cy - 5, 22.5))
    for side in (-1, 1):                                                  # the lower town, east and west
        for row, (x, z) in enumerate(((22.5, 0), (28.5, 1.6), (35, 3.4), (42.5, 5.4), (51, 7.4))):
            if z:
                b.box((side * (x + 40), 17.4, z / 2 - .1), (82, 60, z), "stone" if row % 2 else "stone_dark", **STRAIGHT)
            for i in range(11):
                y = -12 + i * 4.7 + rnd(i + row * 9) * .8
                if (side * x - cx) ** 2 + (y - cy) ** 2 > 45 ** 2 and rnd(i * 7 + row * 3 + side) > .08:
                    far_house(b, side * (x + rnd(i) * .8), y, z, 90 if side < 0 else -90, i * 5 + row * 31 + side * 400, 4.0)
    for i in range(24):                                                   # rooftops just behind the trading house
        x = -30 + i * 2.62
        if abs(x) > 3:
            far_house(b, x * 1.55, 20.4 + rnd(i) * .8, 0, 0, 900 + i, 3.9)
    for i in range(26):                                                   # the far bank
        x = -62 + i * 5
        if abs(x) > 3.6:
            far_house(b, x, -39 - rnd(i) * 1.5, 0, 180, 700 + i)
            if i % 2:
                far_house(b, x + 2, -46, 0, 180, 760 + i, 4.6)
        t = Blocks("t"); piece_plane_tree(t, 1.1); b.merge(t, (x + 2.5 if abs(x + 2.5) > 3 else 5, -33.8, 0))
    for i in range(16):                                                   # trees along the near quay
        x = (4.6 + (i // 2) * 4.2) * (1 if i % 2 else -1)
        t = Blocks("t"); piece_plane_tree(t, 1.0); b.merge(t, (x, -16.4, 0))
    for s in (-1, 1):                                                     # city wall beyond the gate
        b.box((s * 34, -14, 1.5), (38, .7, 3.0), "stone", **STRAIGHT)
        b.box((s * 34, -14, 3.05), (38, .9, .20), "stone_dark", **STRAIGHT)
        for i in range(26):
            b.box((s * (15.9 + i * 1.45), -14, 3.35), (.7, .8, .42), "stone", **STRAIGHT)
        for x in (15.2, 30, 45):
            b.cyl((s * x, -14, 3.2), 1.5, 6.4, "stone", sides=10)
            b.cyl((s * x, -14, 7.3), 1.85, 2.2, "roof_blue", sides=10, r2=0)
    for i in range(9):                                                    # an aqueduct off to the hills
        x, y = 34 + i * 6.2, 44 - i * 1.6
        b.box((x, y, 6.5), (1.5, 1.7, 13), "stone_light", **STRAIGHT)
        for s in (-1, 1):
            b.box((x + s * 1.25, y - s * .3, 11.6), (1.3, 1.5, 1.7), "stone_light", rot=(0, s * 38, -14.5), **STRAIGHT)
        b.box((x + 3.1, y - .8, 13.2), (6.7, 1.9, 1.2), "stone", rot=(0, 0, -14.5), **STRAIGHT)
    b.cyl((66, 84, 8), 34, 18, "hill", sides=9, r2=17)                       # the King's castle on its own hill
    k = Blocks("k"); piece_castle(k); b.merge(k, (62, 84, 16), 0, 1.05)
    for i in range(30):                                                   # hills all round
        a = i * math.tau / 30 + .1
        r, big = 142 + (i * 5 % 9) * 4, 26 + (i * 7 % 6) * 4
        b.cyl((math.cos(a) * r, 20 + math.sin(a) * r, big * .22), big, big * .55, "hill" if i % 2 else "hill_far", sides=7, r2=big * .3, rot=(0, 0, i * 33))
    for i, (x, c) in enumerate(((-15, "crimson"), (19, "frost"), (-38, "star"))):
        t = Blocks("t"); piece_boat(t, c); b.merge(t, (x, -22.5 - i * 2.4, WATER_Z), 78 + i * 17)

WINDMILLS = [(14.0, 34.5, 6.0, 8, 1.0), (-33.0, 17.0, 1.6, 35, 1.05), (37.0, 25.0, 3.4, -28, 1.15)]  # x, y, z, turn, scale

def terrace():
    """Tall houses shoulder to shoulder round the square."""
    out, n = [], 0
    for side in (-1, 1):
        for i in range(7):
            out.append((side * 16.3, -10.9 + i * 4.05, 90 if side < 0 else -90, 4.05, n)); n += 1
        out.append((side * 11.0, 13.2, 0, 4.3, n)); n += 1
    return [(f"house_t{i}", piece_townhouse, dict(w=w, floors=3 + (rnd(i + 60) > .55), wall=pick(WALLS_CITY, i + 5),
             roof=pick(("roof_blue", "steel_dark", "roof_blue", "roof_red"), i + 31), seed=i,
             shop=pick(("crimson", "teal", "frost", "orange"), i) if i % 3 else None), x, y, deg) for x, y, deg, w, i in out]

TOWN_BUILDINGS = [  # name, piece, options, x, y, turn (0 faces the gate)
    ("trading_house", piece_trading_house, {}, 0, 13.0, 0),
    ("house_hatter", piece_house, dict(roof="roof_red"), -11.4, 3.2, 90),
    ("house_goose", piece_house, dict(roof="roof_dark", wall="plaster_warm", door=.9), -11.4, -4.6, 90),
    ("house_dyer", piece_house, dict(roof="roof_blue", door=.9), 11.4, 3.2, -90),
    ("house_baker", piece_house, dict(roof="roof_red", wall="plaster_warm"), 11.4, -4.6, -90),
    ("gate", piece_gate, {}, 0, -14.0, 0), *terrace(),
]
TOWN_DECOR = [  # piece, options, x, y, turn, scale
    (piece_fountain, {}, 0, 1.0, 0, 1), (piece_bridge, {}, 0, 0, 0, 1),
    (piece_stall, dict(a="crimson"), -7.4, 3.2, 90, 1), (goods_hats, {}, -7.4, 3.2, 90, 1),
    (piece_stall, dict(a="frost"), 7.4, 3.2, -90, 1), (goods_cloth, {}, 7.4, 3.2, -90, 1),
    (piece_stall, dict(a="orange"), 7.4, -4.6, -90, 1), (goods_pies, {}, 7.4, -4.6, -90, 1),
    (piece_sign, dict(icon="hat"), -6.6, 1.5, 90, 1), (piece_sign, dict(icon="cloth"), 6.6, 4.9, -90, 1),
    (piece_sign, dict(icon="pie"), 6.6, -2.9, -90, 1), (piece_sign, dict(icon="goose"), -6.0, -7.2, 90, 1),
    (piece_fence, dict(n=3), -6.3, -4.6, 90, 1), (piece_fence, dict(n=3), -7.8, -3.1, 0, 1),
    (piece_fence, dict(n=3), -7.8, -6.1, 0, 1),
    (piece_cart, {}, 4.4, -10.4, 35, 1), (piece_cafe, {}, 5.0, -7.6, 0, 1), (piece_cafe, {}, 7.7, -7.9, 40, 1),
    (piece_lamp, {}, -2.6, -6.5, 0, 1), (piece_lamp, {}, 2.6, -3.6, 0, 1),
    (piece_lamp, {}, -4.0, 5.6, 0, 1), (piece_lamp, {}, 4.0, 5.6, 0, 1),
    (piece_planter, dict(w=2.4), -9.4, 7.9, 0, 1), (piece_planter, dict(w=2.4), 9.4, 7.9, 0, 1),
    (piece_planter, dict(w=2.0), -3.4, -10.6, 90, 1), (piece_planter, dict(w=2.0), 2.7, -7.6, 90, 1),
    (piece_tree, {}, -5.6, 8.2, 20, 1), (piece_tree, dict(c="blossom", d="blossom"), 5.8, 8.0, 50, .9),
    (piece_tree, dict(c="blossom", d="blossom"), -6.6, -10.2, 10, .95), (piece_tree, {}, 9.6, -10.2, 30, 1.05),
    (piece_tree, {}, -10.8, -10.4, 70, 1.1),
    (prop_barrel, {}, 8.8, -2.4, 0, 1), (prop_barrel, {}, 9.0, -1.7, 0, .9), (prop_crate, {}, -9.0, 5.2, 15, 1),
    (prop_crate, {}, 8.9, 1.2, -12, 1),
]
BUNTING = [((-4.0, 5.6, 3.0), (4.0, 5.6, 3.0)), ((-4.0, 5.6, 3.0), (-9.4, 3.2, 4.0)), ((4.0, 5.6, 3.0), (9.4, 3.2, 4.0)),
           ((-2.6, -6.5, 3.0), (2.6, -3.6, 3.0)), ((2.6, -3.6, 3.0), (9.4, -4.6, 4.0)), ((-2.6, -6.5, 3.0), (-9.4, -4.6, 4.0))]
TOWN_SPOTS = {
    "SPOT_gate": (0, -23.5, 0, 180), "SPOT_pip": (1.5, -8.2, 0, -10), "SPOT_house_out": (0, 7.0, 0, 0),
    "SPOT_house_door": (0, 9.3, .30, 0), "SPOT_hatter": (-8.35, 3.2, 0, 90), "SPOT_dyer": (8.35, 3.2, 0, -90),
    "SPOT_baker": (8.35, -4.6, 0, -90), "SPOT_bram": (-5.6, -5.6, 0, 80),
    "SPOT_goose_a": (-7.2, -4.0, .08, 40), "SPOT_goose_b": (-8.4, -5.2, .08, 130), "SPOT_goose_c": (-7.3, -5.4, .08, 90),
}
TOWN_SOLID = [  # x, y, width, depth, height, turn
    (0, 13, 13.3, 6.3, 7, 0), (-11.4, 3.2, 4.7, 4.1, 5, 90), (-11.4, -4.6, 4.7, 4.1, 5, 90), (11.4, 3.2, 4.7, 4.1, 5, 90),
    (11.4, -4.6, 4.7, 4.1, 5, 90), (-10.4, 13.2, 7.6, 4.1, 5, 0), (10.4, 13.2, 7.6, 4.1, 5, 0),
    (-7.4, 3.2, 2.4, 1.0, 2.6, 90), (7.4, 3.2, 2.4, 1.0, 2.6, 90), (7.4, -4.6, 2.4, 1.0, 2.6, 90),
    (-7.8, -4.6, 3.2, 3.2, 1.6, 0), (4.4, -10.4, 1.5, 2.2, 1.6, 35), (5.0, -7.6, 1.7, 1.7, 1, 0), (7.7, -7.9, 1.7, 1.7, 1, 40),
    (-5.6, 8.2, .5, .5, 3, 0), (5.8, 8.0, .5, .5, 3, 0), (-6.6, -10.2, .5, .5, 3, 0), (9.6, -10.2, .5, .5, 3, 0), (-10.8, -10.4, .5, .5, 3, 0),
    (-2.6, -6.5, .3, .3, 3, 0), (2.6, -3.6, .3, .3, 3, 0), (-4, 5.6, .3, .3, 3, 0), (4, 5.6, .3, .3, 3, 0),
    (-6.6, 1.5, .3, .3, 3, 0), (6.6, 4.9, .3, .3, 3, 0), (6.6, -2.9, .3, .3, 3, 0), (-6.0, -7.2, .3, .3, 3, 0),
    (-2.9, 9.05, .6, .6, 5, 0), (-1.9, 9.05, .6, .6, 5, 0), (1.9, 9.05, .6, .6, 5, 0), (2.9, 9.05, .6, .6, 5, 0),
    (-9.4, 7.9, 2.4, .7, .9, 0), (9.4, 7.9, 2.4, .7, .9, 0), (-3.4, -10.6, .7, 2.0, .9, 0), (2.7, -7.6, .7, 2.0, .9, 0),
    (8.9, -2.0, 1.0, 1.4, 1, 0), (-9.0, 5.2, .7, .7, .7, 0), (8.9, 1.2, .7, .7, .7, 0),
    (-13.9, 0, .5, 34, 5, 0), (13.9, 0, .5, 34, 5, 0),                     # the terraces
    (-8.5, -14, 13.6, 1.6, 5, 0), (8.5, -14, 13.6, 1.6, 5, 0),              # the city wall, open at the gate
    (-2.25, -23.5, .5, 18, 3, 0), (2.25, -23.5, .5, 18, 3, 0),              # the bridge
    (-6, -15.6, 7.0, .4, 3, 0), (6, -15.6, 7.0, .4, 3, 0), (0, -31.6, 6, .5, 4, 0),
]

TOWN_OFFSET = 140   # metres to the right of the hall in the .blend file only

def make_town(coll, solid_coll):
    b = Blocks("ground"); town_ground(b); b.build(coll)
    b = Blocks("city"); make_city(b)
    for x, y, z, deg, scale in WINDMILLS:
        p = Blocks("p"); piece_windmill(p); b.merge(p, (x, y, z), deg, scale)
    b.build(coll)
    for i, (x, y, z, deg, scale) in enumerate(WINDMILLS):
        s = Blocks(f"sails_{i}"); piece_sails(s)
        ob = s.build(coll)
        t = math.radians(deg)
        turn(ob, x + math.sin(t) * 2.35 * scale, y - math.cos(t) * 2.35 * scale, z + 7.7 * scale, deg)
        ob.scale = (scale,) * 3
    south, north = RIVER
    b = Blocks("water"); b.box((0, (south + north) / 2, WATER_Z - .1), (320, north - south, .2), "water", **STRAIGHT); b.build(coll)
    b = Blocks("ripples")                                                 # repeats every 12 m, so it can drift for ever
    for i in range(24):
        for tile in range(-9, 10):
            b.flat((tile * 12 + rnd(i) * 12, south + 1 + rnd(i + 40) * (north - south - 2), WATER_Z + .02), .7 + rnd(i + 9) * 1.3, .10, "foam", 0)
    b.build(coll)
    b, tall = Blocks("decor"), {}
    for make, opts, x, y, deg, scale in TOWN_DECOR:
        # Trees and stalls stay separate, so the game can hide one that gets in front of the camera.
        alone = make in (piece_tree, piece_pine, piece_stall, piece_cafe) or make.__name__.startswith("goods_")
        into = tall.setdefault((x, y), Blocks(f"tall_{len(tall)}")) if alone else b
        p = Blocks("p"); make(p, **opts); into.merge(p, (x, y, 0), deg, scale)
    for ends in BUNTING:
        bunting(b, *ends)
    for t in [b, *tall.values()]:
        t.build(coll)
    for name, make, opts, x, y, deg in TOWN_BUILDINGS:
        b = Blocks(name); make(b, **opts)
        turn(b.build(coll), x, y, 0, deg)
    place_spots(TOWN_SPOTS, coll)
    c = Blocks("town_collision")
    c.box((0, 0, -.25), (70, 70, .5 + .04), "stone", bevel=0)
    for i, z in enumerate((.10, .20, .30)):
        c.box((0, 10 - 1.55 + i * .28, z / 2), (6.6 - i * .4, 1.9 - i * .5, z), "stone", bevel=0)
    c.cyl((0, 1, 1.0), 1.95, 2.0, "stone", sides=12)
    for x, y, w, d, h, deg in TOWN_SOLID:
        c.box((x, y, h / 2), (w, d, h), "stone", rot=(0, 0, deg), bevel=0)
    c.build(solid_coll).display_type = "WIRE"

# ------------------------------------------------------------ build + export
def new_coll(name, parent):
    c = bpy.data.collections.new(name)
    parent.children.link(c)
    return c

def wipe():
    old = bpy.data.collections.get(ROOT)
    if old:
        for ob in list(old.all_objects):
            bpy.data.objects.remove(ob)
        for c in list(old.children_recursive) + [old]:
            bpy.data.collections.remove(c)
    for a in [a for a in bpy.data.actions if a.name.split(".")[0] in CLIPS]:
        bpy.data.actions.remove(a)
    for block in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images):
        for d in [d for d in block if d.users == 0 and not getattr(d, "use_fake_user", False)]:
            block.remove(d)

def build_all():
    global MATS
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    wipe()
    bpy.context.scene.render.fps = FPS
    MATS = make_materials()
    root = new_coll(ROOT, bpy.context.scene.collection)
    chars, props = new_coll("FX_characters", root), new_coll("FX_props", root)
    hall, solid = new_coll("FX_hall", root), new_coll("FX_collision", root)
    arm = make_armature(chars)
    for i, (name, make) in enumerate(CHARACTERS.items()):
        rig = bpy.data.objects.new(f"rig_{name}", arm)
        chars.objects.link(rig)
        b = Blocks(name); make(b); b.build(chars, rig)
        if name == "apprentice":
            make_clips(rig)
        rig.location = (i * 1.3, -14, 0)                                  # lined up outside the hall
    meshes = {}
    for i, (name, make) in enumerate(PROPS.items()):
        b = Blocks(name); make(b)
        ob = b.build(props)
        meshes[name] = ob.data
        ob.location = (12 + (i % 4) * 3, -6 + (i // 4) * 3, 0)
    make_hall(hall, solid, meshes)
    town, town_solid = new_coll("FX_town", root), new_coll("FX_town_collision", root)
    make_town(town, town_solid)
    for ob in list(town.objects) + list(town_solid.objects):              # built at the origin; parked away from the hall
        ob.location.x += TOWN_OFFSET

def export(path, objects, **opts):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    args = dict(filepath=path, export_format="GLB", use_selection=True, export_animations=False,
                export_apply=False, export_yup=True)
    args.update(opts)
    bpy.ops.export_scene.gltf(**args)

def export_at_origin(path, top, objects, **opts):
    keep = top.matrix_world.copy()
    top.matrix_world = Matrix()
    bpy.context.view_layer.update()
    export(path, objects, **opts)
    top.matrix_world = keep

def export_all():
    c = bpy.data.collections
    for rig in [o for o in c["FX_characters"].objects if o.type == "ARMATURE"]:
        name = rig.name.replace("rig_", "")
        export_at_origin(f"{OUT}/characters/{name}.glb", rig, [rig] + list(rig.children))
    rig = bpy.data.objects["rig_apprentice"]
    export_at_origin(f"{OUT}/animations.glb", rig, [rig], export_animations=True,
                     export_animation_mode="ACTIONS", export_force_sampling=True)
    for ob in c["FX_props"].objects:
        export_at_origin(f"{OUT}/props/{ob.name}.glb", ob, [ob])
    export(f"{OUT}/hall.glb", list(c["FX_hall"].objects))
    export(f"{OUT}/hall_collision.glb", list(c["FX_collision"].objects), export_materials="NONE")
    for name in ("town", "town_collision"):
        obs = list(c["FX_" + name].objects)
        for ob in obs:
            ob.location.x -= TOWN_OFFSET
        bpy.context.view_layer.update()
        export(f"{OUT}/{name}.glb", obs, **({"export_materials": "NONE"} if "collision" in name else {}))
        for ob in obs:
            ob.location.x += TOWN_OFFSET

if __name__ == "__main__":
    if REBUILD:
        build_all()
    export_all()
    if REBUILD:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(BLEND), copy=True)
    print("FX models written to", OUT)
