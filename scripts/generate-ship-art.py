"""Generate transparent top-down ship illustrations for all 25 era x ship slots.
Original vector-style raster artwork created for this project (CC0).
Run: python scripts/generate-ship-art.py
"""
from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(__file__), "..", "src", "assets", "ships")
os.makedirs(OUT, exist_ok=True)
S = 4  # supersample
W = 640*S  # per-ship height below matches the ship's cell-span aspect (5:1 … 2:1) so object-fit:contain fills its board overlay

# era palettes: hull, deck, accent, detail
PAL = {
 "classic":  dict(hull=(36,86,166), deck=(215,227,244), accent=(18,52,107), detail=(245,248,255)),
 "ancient":  dict(hull=(122,75,22), deck=(231,211,173), accent=(90,54,14), detail=(196,154,92)),
 "medieval": dict(hull=(61,90,58), deck=(216,224,205), accent=(42,66,40), detail=(240,235,214)),
 "wwii":     dict(hull=(47,82,115), deck=(206,219,230), accent=(31,78,121), detail=(240,244,247)),
 "modern":   dict(hull=(11,110,122), deck=(207,227,232), accent=(7,72,82), detail=(230,245,248)),
}
# ship length factor (cells)
LEN = {"carrier":5,"battleship":4,"cruiser":3,"submarine":3,"destroyer":2}

def hull_points(cx, cy, length, width, pointed=True, angular=False):
    x0, x1 = cx-length//2, cx+length//2
    y0, y1 = cy-width//2, cy+width//2
    if angular:
        return [(x0+width//3,y0),(x1-width//2,y0),(x1,cy),(x1-width//2,y1),(x0+width//3,y1),(x0,cy)]
    pts=[]
    # smooth pointed hull using many points
    import math
    for i in range(41):
        t=i/40
        x=x0+length*t
        # width profile: taper at ends, fuller middle
        taper = math.sin(math.pi*min(max(t,0.02),0.98))**0.55
        w = width/2 * (0.25+0.75*taper)
        pts.append((x, cy-w))
    for i in range(40,-1,-1):
        t=i/40
        x=x0+length*t
        taper = math.sin(math.pi*min(max(t,0.02),0.98))**0.55
        w = width/2 * (0.25+0.75*taper)
        pts.append((x, cy+w))
    return pts

def draw_ship(era, ship):
    pal=PAL[era]
    lf=LEN[ship]
    H=int(W/lf)
    img=Image.new("RGBA",(W,H),(0,0,0,0))
    d=ImageDraw.Draw(img)
    cx,cy=W//2,H//2
    length=int(W*0.92)
    width=int(H*0.64) if ship!="submarine" else int(H*0.52)
    x0,x1=cx-length//2,cx+length//2
    y0,y1=cy-width//2,cy+width//2
    angular = era=="modern"
    pts=hull_points(cx,cy,length,width,angular=angular)
    # shadow
    sh=[(x+6*S,y+7*S) for x,y in pts]
    d.polygon(sh, fill=(0,0,0,60))
    # oars for ancient/medieval cruiser etc (draw before hull? behind)
    if era=="ancient" or (era=="medieval" and ship in ("cruiser","submarine","destroyer")):
        oar_col=pal["accent"]+(255,)
        n= 8 if ship=="carrier" else 6 if ship in ("battleship","cruiser") else 5
        for i in range(n):
            ox=x0+length*(0.18+0.64*i/max(n-1,1))
            d.line([(ox,y0-4*S),(ox-14*S,y0-13*S)], fill=oar_col, width=3*S)
            d.line([(ox,y1+4*S),(ox-14*S,y1+13*S)], fill=oar_col, width=3*S)
    # hull
    d.polygon(pts, fill=pal["hull"]+(255,), outline=pal["accent"]+(255,))
    # deck inset
    inset=int(width*0.16)
    deck_pts=hull_points(cx,cy,length-2*inset,int(width*0.62),angular=angular)
    d.polygon(deck_pts, fill=pal["deck"]+(255,))
    # era-specific details
    mid_y=cy
    if era=="ancient":
        # ram
        d.polygon([(x1,cy-8*S),(x1+28*S,cy),(x1,cy+8*S)], fill=(180,140,60,255))
        # stern curl
        d.ellipse([x0-2*S,cy-14*S,x0+26*S,cy+14*S], outline=pal["accent"]+(255,), width=4*S)
        # bronze strip + rowers dots
        d.line([(x0+30*S,cy),(x1-30*S,cy)], fill=pal["accent"]+(180,), width=3*S)
        for i in range(6):
            ox=x0+length*(0.22+0.56*i/5)
            d.ellipse([ox-6*S,cy-6*S,ox+6*S,cy+6*S], fill=pal["detail"]+(255,))
        if ship=="carrier":
            d.rectangle([cx-22*S,cy-20*S,cx+22*S,cy+20*S], fill=pal["accent"]+(255,))
    elif era=="medieval":
        # castles fore/aft
        d.rectangle([x0+18*S,y0+8*S,x0+58*S,y1-8*S], fill=pal["accent"]+(255,))
        d.rectangle([x1-58*S,y0+8*S,x1-18*S,y1-8*S], fill=pal["accent"]+(255,))
        # mast + sail (top-down: mast circle + pale sail rectangle across)
        d.rectangle([cx-28*S,cy-width//4,cx+28*S,cy+width//4], fill=(245,240,220,235), outline=pal["accent"]+(255,))
        d.ellipse([cx-9*S,cy-9*S,cx+9*S,cy+9*S], fill=pal["hull"]+(255,))
        if ship=="submarine":
            # longship shields
            for i in range(5):
                ox=x0+length*(0.25+0.5*i/4)
                d.ellipse([ox-9*S,y0+2*S,ox+9*S,y0+20*S], fill=(200,60,40,255), outline=(255,255,255,255), width=2*S)
                d.ellipse([ox-9*S,y1-20*S,ox+9*S,y1-2*S], fill=(200,60,40,255), outline=(255,255,255,255), width=2*S)
            d.polygon([(x1,cy-14*S),(x1+30*S,cy),(x1,cy+14*S)], fill=pal["hull"]+(255,))
    else:
        # modern steel ships
        if ship=="carrier":
            # flight deck
            d.rectangle([x0+16*S,cy-width//3,x1-40*S,cy+width//3], fill=pal["detail"]+(255,), outline=pal["accent"]+(255,))
            d.rectangle([cx+30*S,cy-width//3-10*S,cx+70*S,cy-8*S], fill=pal["hull"]+(255,)) # island
            d.line([(x0+50*S,cy),(x1-70*S,cy)], fill=pal["accent"]+(200,), width=4*S)
            for i in range(4):
                ox=x0+length*(0.25+0.15*i)
                d.rectangle([ox,cy-12*S,ox+14*S,cy+12*S], fill=pal["accent"]+(255,))
        elif ship=="submarine":
            # conning tower
            d.rounded_rectangle([cx-26*S,cy-16*S,cx+26*S,cy+16*S], radius=8*S, fill=pal["accent"]+(255,))
            # bow planes / tail fins
            d.polygon([(x0+30*S,y0),(x0+10*S,y0-18*S),(x0+50*S,y0+6*S)], fill=pal["accent"]+(255,))
            d.polygon([(x0+30*S,y1),(x0+10*S,y1+18*S),(x0+50*S,y1-6*S)], fill=pal["accent"]+(255,))
            d.polygon([(x1-16*S,cy),(x1+6*S,cy-22*S),(x1+6*S,cy+22*S)], fill=pal["accent"]+(255,))
            d.line([(x0+40*S,cy),(x1-40*S,cy)], fill=pal["detail"]+(255,), width=3*S)
        else:
            # turrets
            n={"battleship":3,"cruiser":2,"destroyer":2}.get(ship,2)
            for i in range(n):
                ox=x0+length*(0.28+0.44*i/max(n-1,1)) if n>1 else cx
                d.ellipse([ox-16*S,cy-16*S,ox+16*S,cy+16*S], fill=pal["accent"]+(255,), outline=pal["detail"]+(255,), width=2*S)
                d.ellipse([ox-6*S,cy-6*S,ox+6*S,cy+6*S], fill=pal["detail"]+(255,))
            # superstructure
            d.rectangle([cx-18*S,cy-12*S,cx+18*S,cy+12*S], fill=pal["detail"]+(255,), outline=pal["accent"]+(255,))
            if ship=="battleship":
                d.rectangle([x1-44*S,cy-10*S,x1-28*S,cy+10*S], fill=pal["accent"]+(255,))
            if era=="classic":
                d.line([(x0+24*S,cy),(x1-24*S,cy)], fill=pal["hull"]+(160,), width=3*S)
    # resize down
    img=img.resize((640,int(640/lf)), Image.LANCZOS)
    return img

for era in PAL:
    for ship in LEN:
        im=draw_ship(era,ship)
        path=os.path.join(OUT,f"{era}-{ship}.png")
        im.save(path, optimize=True)
        print(path, im.size, im.mode)
print("done")
