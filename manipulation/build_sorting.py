"""Build the transport workcell alongside the original single-cube model."""
import gzip
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
import mujoco
from .build_model import ROOT

def build():
    tree = ET.parse(ROOT / 'workcell.xml')
    world = tree.find('worldbody')
    for name in ('tray_l','tray_r','tray_back'):
        world.remove(world.find(f"geom[@name='{name}']"))
    base = world.find("geom[@name='tray_base']")
    base.set('size','.059 .06 .006')
    base.set('rgba','.50 .49 .45 1')
    for color,x,rgba in [('green',.33,'.08 .88 .12 1'),('blue',.62,'.07 .12 .94 1')]:
        body=ET.SubElement(world,'body',name=color,pos=f'{x} -.12 .383')
        ET.SubElement(body,'freejoint',name=color+'_joint')
        ET.SubElement(body,'geom',name=color+'_geom',type='box',size='.022 .022 .022',mass='.065',friction='1.2 .02 .001',rgba=rgba,condim='4')
        ET.SubElement(world,'geom',name=color+'_tray',type='box',size='.059 .06 .006',pos=f'{x} .24 .366',rgba='.50 .49 .45 1')
    ET.SubElement(world,'geom',name='rest',type='box',pos='.44 .065 .385',size='.058 .060 .025',rgba='.55 .55 .55 1')
    # Hollow cover blocks observation from both cameras without moving the cube.
    lid=ET.SubElement(world,'body',name='cover',pos='.62 -.12 -.8')
    for x,y,z,s in [(0,0,.10,'.055 .055 .006'),(0,-.05,.05,'.055 .005 .05'),(0,.05,.05,'.055 .005 .05'),(.05,0,.05,'.005 .05 .05'),(-.05,0,.05,'.005 .05 .05')]:
        ET.SubElement(lid,'geom',type='box',size=s,pos=f'{x} {y} {z}',rgba='.32 .34 .38 1')
    with tempfile.TemporaryDirectory() as tmp:
        # Keep resolution of mesh paths independent of output location.
        tree.find('compiler').set('meshdir',str((ROOT/'panda/assets').resolve()))
        xml=Path(tmp)/'model.xml'; tree.write(xml)
        model=mujoco.MjModel.from_xml_path(str(xml))
        raw=Path(tmp)/'model.mjb'; mujoco.mj_saveModel(model,str(raw))
        Path('dist/assets/sorting.mjb.gz').write_bytes(gzip.compress(raw.read_bytes(),mtime=0))
if __name__=='__main__': build()
