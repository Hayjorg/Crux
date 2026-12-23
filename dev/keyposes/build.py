"""python3 build.py guides_dir : turns the guides into jobs/<id>/ (prompt.txt, 1-guide.jpg, 2-look.jpg, 3-look.jpg, shape.png, pose.json), ready for run.sh or run.ps1."""
import sys, os, json, shutil
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); G = sys.argv[1]; L = json.load(open(os.path.join(HERE, 'poses.json'))); ART = os.path.join(HERE, '../../assets/mascot/climber/variants/nopack/climb/climb-%s.png')
HEAD = """Use the built-in image generation tool to make exactly one picture. Do not write code, do not draw with a script, and do not look for other files.

Three pictures are attached.
Picture 1 is a POSE GUIDE from a rough 3D model. Take only the pose, the size and the place on the canvas from it. Do not copy its smooth plastic look, its big cracks or its simple shoes.
Pictures 2 and 3 are the finished game character. Take everything about the LOOK from them: the painted clay texture with fine cracks, the warm soft light from the upper left, the colors, the thin dark edges, the fists, the shoes, the shorts with rolled cuffs, and the chalk bag.
"""
RULES = """
Must match pictures 2 and 3:
- Big smooth dome head seen from behind, warm sand skin, with ONE dark brown stripe from front to back. No hair, no ears, no face.
- Plain cream T-shirt, short sleeves. Dark brown-grey shorts with rolled cuffs.
- We see the BACK of his shorts and belt: a plain brown belt with two or three belt loops and a plain seat. NO buckle, NO fly, NO button, NO front pockets.
- One orange chalk bag with a cream rim and a cream zigzag, on his right hip.
- Orange and dark brown climbing shoes with dark soles. Small closed fists. No backpack.

Must match picture 1:
- Upright portrait canvas, 1024 x 1536. The body has the same size and place as in picture 1: head, shoulders, hips, knees, feet and hands line up with it. Do not zoom, crop, tilt or mirror.
- Seen straight from behind. Arms and legs keep the same thickness as in pictures 2 and 3.

Transparent background. No wall, no holds, no ground, no shadow on the ground, no glow, no text, no border. Nothing touches the edge of the canvas."""
POSE = {
 'pose-m145': "Paint the character in the middle of a climbing move. Both fists are level, just beside his head, elbows low and bent. His weight is on his right foot (right side of the picture), knee bent outward. The left foot has just left its hold and hangs loose. The shirt pulls up from the belt toward both shoulders, with soft folds from the armpits across the back.",
 'pose-m130': "Paint the character low in a climbing move, about to stand up. His left arm (left side of the picture) is high, fist above his head. His right fist is beside his head, elbow bent down. His right knee is bent out to the side with that foot high. His left leg trails low, the foot just off its hold. The shirt stretches toward the raised left arm, with folds running from the left armpit to the right hip.",
 'pose-m045': "Paint the character in the middle of a climbing move. Both fists are level, just beside his head, elbows low and bent. His weight is on his left foot (left side of the picture), knee bent outward. The right foot has just left its hold and hangs loose. The shirt pulls up from the belt toward both shoulders, with soft folds from the armpits across the back.",
 'pose-m030': "Paint the character low in a climbing move, about to stand up. His right arm (right side of the picture) is high, fist above his head. His left fist is beside his head, elbow bent down. His left knee is bent out to the side with that foot high. His right leg trails low, the foot just off its hold. The shirt stretches toward the raised right arm, with folds running from the right armpit to the left hip.",
 'piece-torso': "Paint ONLY the clothes on his body, as a cut-out piece for animation: the cream T-shirt with both short sleeves lifted out to the sides, the plain back of the belt with its loops, and the shorts with rolled cuffs. NO head, NO arms, NO legs, NO chalk bag. This is his BACK: NO buckle, NO fly, NO button. Paint the whole back of the shirt, collar and shorts, also where the head and the bag would normally cover them. The sleeves and the shorts legs simply end, with a dark inside.",
 'piece-shoes': "Paint ONLY his two climbing shoes, as cut-out pieces for animation, standing flat and seen straight from behind: heels toward us, toes pointing away. Left shoe on the left, right shoe on the right, with a clear gap between them. Orange panels, dark brown edges and thick dark sole, a dark collar and a small pull tab at the heel, like the shoes in pictures 2 and 3. NO legs, NO socks, no person.",
 'piece-arm': "Paint ONLY his left arm, as a cut-out piece for animation, seen from behind: the short cream sleeve at the right end, the upper arm going left, the elbow bent, the forearm going straight up and a small closed fist on top. NO body, NO head.",
}
PIECE = """
Match pictures 2 and 3 for color, texture and light, and picture 1 for shape, size and place.
Upright portrait canvas, 1024 x 1536. Transparent background. No wall, no ground, no shadow, no glow, no text, no border. Nothing touches the edge of the canvas."""
def flat(src, dst, top=0):
    a = Image.open(src).convert('RGBA'); a = a.crop((0, top, a.width, a.height)); b = Image.new('RGB', a.size, (214, 214, 214)); b.paste(a, (0, 0), a); b.save(dst, quality=93, subsampling=0)
for q in L['pictures']:
    d = os.path.join(HERE, 'jobs', q['id']); os.makedirs(d, exist_ok=True)
    flat(os.path.join(G, q['id']+'-guide.png'), os.path.join(d, '1-guide.jpg'))
    Image.open(os.path.join(G, q['id']+'-guide.png')).resize((640, 960)).split()[3].save(os.path.join(d, 'shape.png'), icc_profile=None)
    for i, r in enumerate(q['ref']): flat(ART % r.split(':')[0], os.path.join(d, '%d-look.jpg' % (i+2)), 690 if r.endswith(':shoes') else 0)     # hang-two wrongly has the buckle on his back, so only its shoes are shown
    shutil.copy(os.path.join(G, q['id']+'.json'), os.path.join(d, 'pose.json'))
    open(os.path.join(d, 'prompt.txt'), 'w', newline='\n').write(HEAD+'\n'+POSE[q['id']]+'\n'+(PIECE if q['id'].startswith('piece') else RULES)+'\n')
open(os.path.join(HERE, 'jobs', 'order.txt'), 'w', newline='\n').write('\n'.join(q['id'] for q in L['pictures'])+'\n')
