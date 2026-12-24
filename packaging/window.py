# How the window of the disk image looks: Fiever, an arrow, and Applications. Read by dmgbuild.
# The arrow and the words are in window.png (and window@2x.png for sharp screens).
import os

app = defines["app"]  # noqa: F821  (dmgbuild provides it)
name = os.path.basename(app)

files = [app]
symlinks = {"Applications": "/Applications"}
hide_extensions = [name]
background = os.path.join(defines["here"], "window.png")  # noqa: F821
icon_locations = {name: (165, 165), "Applications": (475, 165)}
window_rect = ((200, 200), (640, 400))
default_view = "icon-view"
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
icon_size = 112
text_size = 13
format = "ULMO"  # the smallest, and every Mac that runs Fiever can open it
filesystem = "APFS"
