"""Builds the empty-slot pictures of Dentera Imaging (public/imaging/slots/<slot>.svg) from the
UIX icon set (MIT licence, Rakib Shekh / Sigma Studio; see public/imaging/slots/LICENSE-uix-icons.txt),
with thinner lines and the slot grey.

Needs the Iconify icon data: download https://registry.npmjs.org/@iconify/json/-/json-<version>.tgz and
extract package/json/uix.json to x/package/json/uix.json next to where this runs.
Run: python3 scripts/imaging-slot-icons.py 0.7 public/imaging/slots
"""
import json,re,sys,os
W=float(sys.argv[1]); out=sys.argv[2]
os.makedirs(out,exist_ok=True)
d=json.load(open('x/package/json/uix.json'))['icons']
INK="#9b9b9b"
def body(n): return d[n]['body']
def thin(b,w): return re.sub(r'stroke-width="[\d.]+"','stroke-width="%s"'%w,b)
def g(inner,transform=None,w=W):
    t=' transform="%s"'%transform if transform else ''
    return '<g%s>%s</g>'%(t,thin(inner,w))
sm=body('smile-makeover'); sm=sm[:sm.index('m4-12.75')]+'"/>'
def arrow(left):
    # the camera looks from this side
    return '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="%s" d="%s"/>'%(W,
      "M-2.6 12h3m-1.4-1.5L0.4 12l-1.4 1.5" if left else "M26.6 12h-3m1.4-1.5L23.6 12l1.4 1.5")
row=g(body('teeth-row'))
frame=body('xray-skull'); frame=frame[:frame.index('<path d="M8.25')]+'</g>'
icons={
 'ex_front':g(body('face')),
 'ex_smile':g(body('smile')),
 'ex_profile':g(body('face-side')),
 'occ_upper':g(body('teeth-arch-upper')),
 'smile_zoom':g(sm,'translate(0 -2)'),
 'occ_lower':g(body('teeth-arch-lower')),
 'in_right':row+arrow(True),
 'in_front':g(body('mouth-open')),
 'in_left':row+arrow(False),
 'xr_opg':g(body('panoramic-xray')),
 'xr_ceph':g(frame)+g(body('skull-side'),'translate(12 12) scale(0.64) translate(-12.5 -12)',W/0.64),
}
VB={'in_right':'-3.4 0 30.8 24','in_left':'-3.4 0 30.8 24','xr_opg':'-3 -3 30 30','xr_ceph':'-3 -3 30 30'}
for k,v in icons.items():
    vb=VB.get(k,'0 0 24 24'); w,h=vb.split()[2:]
    open(f'{out}/{k}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{w}" height="{h}" color="{INK}">{v}</svg>\n')
print(len(icons))
