"""Build the GL renderer's vertex/index streams and baked maps from pinned Rhine source."""
import json
import os
import runpy
from pathlib import Path
from struct import pack, unpack_from
import argparse
import hashlib
import numpy as np

def read_mesh(path):
    raw = path.read_bytes()
    length = unpack_from('<I', raw, 12)[0]
    gl = json.loads(raw[20:20+length])
    def data(index):
        a = gl['accessors'][index]
        v = gl['bufferViews'][a['bufferView']]
        kind = {5123:'<u2', 5125:'<u4', 5126:'<f4',5121:'u1'}[a['componentType']]
        dims = {'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]
        stride = np.dtype(kind).itemsize
        return np.ndarray((a['count'],dims),kind,raw,
            28+length+v.get('byteOffset',0)+a.get('byteOffset',0),
            (v.get('byteStride',stride*dims),stride))
    for node in gl['nodes']:
        if 'mesh' not in node: continue
        assert not {'translation','matrix','rotation','scale'}.intersection(node)
        for part in gl['meshes'][node['mesh']]['primitives']:
            attrs=part['attributes']
            vertices=np.column_stack([data(attrs['POSITION']), data(attrs['NORMAL'])])
            indices=data(part['indices']).reshape(-1)
            assert indices.max()<len(vertices) and len(indices)%3==0
            yield vertices,indices

def disc():
    # Rhine DiscGeometry.h, including actual bore and thickness at the outer edge.
    phi = np.linspace(0,2*np.pi,193)
    def ring(radius,depth,n):
        return np.column_stack((radius*np.cos(phi),1.85+radius*np.sin(phi),
            np.full_like(phi,depth),n[0]*np.cos(phi),n[0]*np.sin(phi),np.full_like(phi,n[1])))
    idx=np.arange(192)[:,None]+np.array([0,1,193,193,1,194])
    for part,inside,outside,front,back in [(22,.23,1.51,.105,.105),
            (23,.085,1.57,.10,.055),(24,.085,.23,.112,.055)]:
        yield part,np.vstack((ring(inside,front,(0,1)),ring(outside,front,(0,1)))),idx.ravel()
        if back==front: continue
        for radius,nx in [(outside,1),(inside,-1)]:
            yield part,np.vstack((ring(radius,front,(nx,0)),ring(radius,back,(nx,0)))),idx.ravel()
        yield part,np.vstack((ring(inside,back,(0,-1)),ring(outside,back,(0,-1)))),idx.ravel()

def build(source, dest):
    source = source.resolve()
    dest.mkdir(exist_ok=True,parents=True)
    model = source/'Assets/android-3d'
    bake = source/'scripts/bake-archive-lighting.py'
    inputs = [model/'archive-cassette.glb',model/'archive-assembly.glb',bake,Path(__file__)]
    digest = hashlib.sha256(b''.join(f.read_bytes() for f in inputs)).hexdigest()
    stamp = dest.parent/'record.sha256'
    files = ['rack.bin','case.bin','archive-baked-surface.bin','archive-baked-light.bin']
    if stamp.exists() and stamp.read_text()==digest and all((dest/f).is_file() for f in files):
        return
    # Only the shell, lip and metal insert are visible in distant copies.
    for file,glb,selection in [('rack.bin',inputs[0],[0,1,11,14]),('case.bin',inputs[1],range(22))]:
        parts=list(read_mesh(glb))
        assert len(parts)==(17 if file=='rack.bin' else 22)
        points,faces,base=[],[],0
        geometry=[(index,*parts[index]) for index in selection]
        if file=='case.bin': geometry.extend(disc())
        for index,v,i in geometry:
            # Weld away UV seams. Covers are projected in local case coordinates.
            vertices=np.column_stack([v,np.full(len(v),index)])
            points.append(vertices)
            faces.append(i.astype('<u4')+base)
            base+=len(v)
        verts,remap=np.unique(np.vstack(points).astype('<f4'),axis=0,return_inverse=True)
        indices=remap.reshape(-1)[np.concatenate(faces)].astype('<u4')
        (dest/file).write_bytes(pack('<II',len(verts),len(indices))+verts.tobytes()+indices.tobytes())
        print(file,len(verts),len(indices)//3)
    os.environ.update(RHINE_3D_OUTPUT=str(dest.resolve()),RHINE_BAKE_LIGHT_HALF='1')
    recipes=runpy.run_path(str(bake))
    # Android uses raw RGBA. Skip the desktop BC7 encoder and bake the original six faces.
    pixels=bytearray(1024*1024*4)
    for night in (0,512):
        for face,(x,y,w,h) in recipes['FACE_RECTS'].items():
            for row in range(h):
                for col in range(w):
                    recipes['store_texel'](pixels,((night+y+row)*1024+x+col)*4,
                        recipes['face_sample'](face,col/(w-1),row/(h-1),bool(night)))
        recipes['fill_gutters'](pixels,night)
    (dest/files[2]).write_bytes(pixels)
    recipes['bake_light_field']()
    assert (dest/files[3]).stat().st_size==288*48*24*4
    stamp.write_text(digest)

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('source',type=Path)
    cli.add_argument('dest',type=Path)
    args=cli.parse_args()
    build(args.source,args.dest)
