#!/usr/bin/env python3
"""Writes the generated list the page needs because a browser cannot list a folder:

  assets/unported_object_list.json  every original object and its parent, read from the GM object folders

usage: make_asset_lists.py <lunch_money dir> [<gm objects dir>]
"""
import glob, json, os, re, sys

# The original level editor's own classes, its player and its test scrap. The new editor is not
# built from them, so they are never listed as objects to port or to place.
EDITOR_ONLY_OBJECTS = [
    "oLevelEditor",
    "oLevelPlayer",
    "oLeGuiObj",
    "oLeButton",
    "OLeBtnAlign",
    "OLeBtnLyrConfig",
    "oLeGrabber",
    "oLeGrabRoter",
    "oLeMouse",
    "olePathPoint",
    "oleSpriteHolder",
    "o_le_sprite_sel",
    "sLeListSelect",
    "oTextField",
    "oTxtFldLayer",
    "oTxtFldRoom",
    "oTxtFldSpriteFilter",
    "oTxtObjInit",
    "oTxtObjProp",
    "oRotTest",
]

# Original classes the engine covers itself, such as the controllers, the game manager, the
# console and inventory screens and sound, and dead markers no room places. They are never listed.
ENGINE_OR_DEAD_OBJECTS = [
    "oController",
    "oGame",
    "oCamPlacer",
    "oConsoleView",
    "oInventoryView",
    "oInventoryViewNOT",
    "oSoundGuy",
    "oStart",
    "obs_oCheckPoint",
]

# Original classes ported under other names, never listed under their own.
RENAMED_OBJECTS = [
    "oSdCharBeeTree",
]

NOT_LISTED_OBJECTS = EDITOR_ONLY_OBJECTS + ENGINE_OR_DEAD_OBJECTS + RENAMED_OBJECTS

root = sys.argv[1]
objects_dir = sys.argv[2] if len(sys.argv) > 2 else "/workspace/gm2_legacy/objects"
assets = os.path.join(root, "assets")

# object parents, from each object's definition file
tree = {}
for p in sorted(glob.glob(os.path.join(objects_dir, "*", "*.yy"))):
    name = os.path.basename(p)[:-3]
    if name in NOT_LISTED_OBJECTS:
        continue
    text = open(p, encoding="utf8").read()
    m = re.search(r'"parentObjectId"\s*:\s*\{\s*"name"\s*:\s*"([^"]+)"', text)
    tree[name] = m.group(1) if m else None
with open(os.path.join(assets, "unported_object_list.json"), "w") as f:
    json.dump({"parents": tree}, f, indent="\t")
    f.write("\n")
print("objects", len(tree))
