# The canvas: drawing across the whole screen

Fiever's answers are widgets (cards, maps, sketches, 3D) in their own floating windows, plus one
see-through layer over the whole display where it draws with a red pen *between and on top of*
things: the widgets it just opened and things on the user's screen. To the user it reads as one
canvas. Clicks go through the layer everywhere.

## Anchors

Everything the pen can point at has a name, called an anchor:

| Anchor | Where it comes from |
|---|---|
| A top-level block of the answer, such as `day1`, `map`, `weather` | the names in `root = Stack([...])` |
| Any named Fiever card, such as a `Day`, `Map`, `Place`, `News`, `Weather` or `Fact` | the card's own statement name |
| One stop of a Day: `day1.2` | the Day's name, a dot and the stop's number from 1 |
| Something on the user's screen | a `Spot` line (below) |

The page in each widget window reports where its anchors are; the app keeps them in screen
coordinates and redraws the pen when a window moves or grows.

## The lines the model writes

They are drawing lines like any other (`name = Verb(...)`), written right after the sentence they
belong to, and they appear when that sentence is spoken. The helper takes them out of the drawing
(the renderer never sees them) and sends each as a `canvas.draw` message.

```
btn = Spot([580, 640, 70, 34])          a thing on the user's screen: x, y, width, height in the
                                        snapshot's 0 to 1000 units, 0,0 top left. Invisible: a name.
c1 = Connect(day1, map)                 a pen line with an arrowhead from one anchor to another
c2 = Connect(day1, map, "dotted", "start here")   style "pen" (default), "dotted" or "subtle"; a short note
n1 = Callout(btn, "Add credits")        handwritten words beside an anchor, with a short arrow to it
f1 = Spotlight(day2)                    dims everything else while the answer talks about it
g1 = Circle(btn)  /  Circle([a, b])     a hand-drawn loop round one thing, or round several together
k1 = Keep([code, btn])                  these must stay visible: widgets are placed so as not to cover them
o1 = Order([step1, step2, step3])       a pen number on each (2 to 9): 1 with its own sentence, then one more with each next sentence
place = Place(btn, "large")             Place also takes a Spot's name instead of a box
```

## Messages

helper → app, `canvas.draw`: `{ turnId, line, item }`, where `item` is one of

```
{ kind: "spot", id, box: { x, y, width, height } }               0..1000 of the captured display
{ kind: "connect", id, from, to, style: "pen"|"dotted"|"subtle", note? }
{ kind: "callout", id, at, text }
{ kind: "spotlight", id, at }
{ kind: "circle", id, around: [name, ...] }                      1 to 6 names
{ kind: "keep", id, around: [name, ...] }                        1 to 6 names
```

Names match `^[A-Za-z_][A-Za-z0-9_]{0,39}(\.[0-9]{1,2})?$`. `note` and `text` are 1 to 60 characters.

app → helper, `turn.screen` gains optional `windows`: up to 12 of
`{ app, box: { x, y, width, height }, front? }`, the windows visible on the captured display
(0..1000 units, front-most first, `front: true` only on the window the user is working in). Apps
under Never show these apps are left out. The helper turns it into a note for the model, so it can
judge what on screen is worth keeping visible.

`screen.highlight` and the `highlight_screen` tool are gone: `Spot` with `Circle`, `Callout` or
`Connect` does the same, in time with the voice.

Every verb but `Spot` may be written without a name (`Circle(btn)`); the helper names such a line
`_pen1`, `_pen2` … in the order of the turn. A bare `Spot` is dropped, because a Spot is only a name.

## Rules the app keeps

- A verb whose anchors aren't known (yet) waits; one whose anchors never appear is dropped at the end.
- Everything is cleared when a new question starts, by Clear under the notch, or by Esc.
- A Spotlight ends when Fiever stops speaking. Only one at a time.
- Clicking near a circled or called-out Spot clears the pen, because the user has found it.
- Widgets avoid the Keep anchors, the user's red marks and Spots that are circled.
- A Connect goes straight when nothing is in the way. When a straight line would cross a card it
  isn't pointing at (such as the title of the card a stop sits in), it goes round the side that
  crosses the least, like a bracket. Its note goes beside the line where it covers the least, and
  never on the line or its arrowhead.
- An Order's numbers that the voice hasn't reached when the answer ends are all written then.

## Where it lives

- `panel/src/anchors.ts`: tags every HTML part with its statement's name (a Day's stops as
  `day1.1` …) and posts `{ anchors: { name: [x, y, w, h] } }` to the app whenever they move.
- `app/Sources/Fiever/DrawingPanel.swift`: each widget window turns those into screen rects, and
  says when they change (page update, window moved or resized).
- `app/Sources/Fiever/CanvasPanel.swift`: one click-through window over the display that draws the
  verbs with the red pen, from scratch whenever anything moves. Each stroke keeps its start time,
  so a redraw never makes it start over.
- `app/Sources/FieverCore/Canvas.swift`: the items, the window list, and the geometry (line ends,
  where a note goes, the spotlight's hole), with tests.
- `app/Sources/FieverCore/TurnMachine.swift`: a verb waits for the sentence it belongs to.
