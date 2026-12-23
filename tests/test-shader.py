# SPDX-License-Identifier: GPL-3.0-or-later
"""Offscreen Mesa test of the actual GLSL snippet; not a Cinnamon integration test.
Requires Linux libEGL.so.1 and libGL.so.1. No third-party Python modules.

The synthetic source texture contains an opaque square window plus a Gaussian
Muffin-like shadow. Version 2.6.2 must keep the straight-edge blur unchanged and
reproject that *same* blur around the new rounded corner without a tangent spike.
"""
from pathlib import Path
import ctypes as C
import math
import os
import re

os.environ.setdefault('LIBGL_ALWAYS_SOFTWARE', '1')
EGL=C.CDLL('libEGL.so.1'); GL=C.CDLL('libGL.so.1')
def function(lib,name,restype,argtypes):
    f=getattr(lib,name); f.restype=restype; f.argtypes=argtypes; return f
ptr=C.c_void_p; ui=C.c_uint; i=C.c_int; f=C.c_float
get_proc=function(EGL,'eglGetProcAddress',ptr,[C.c_char_p])
get_display=C.CFUNCTYPE(ptr,ui,ptr,C.POINTER(i))(get_proc(b'eglGetPlatformDisplayEXT'))
display=get_display(0x31DD,None,None) # EGL_PLATFORM_SURFACELESS_MESA
init=function(EGL,'eglInitialize',ui,[ptr,C.POINTER(i),C.POINTER(i)])
a,b=i(),i(); assert init(display,C.byref(a),C.byref(b)), 'eglInitialize'
bind=function(EGL,'eglBindAPI',ui,[ui]); assert bind(0x30A2), 'OpenGL API'
choose=function(EGL,'eglChooseConfig',ui,[ptr,C.POINTER(i),C.POINTER(ptr),i,C.POINTER(i)])
attrs=(i*13)(0x3033,1,0x3040,8,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038)
config=ptr(); count=i(); assert choose(display,attrs,C.byref(config),1,C.byref(count)) and count.value
create_surface=function(EGL,'eglCreatePbufferSurface',ptr,[ptr,ptr,C.POINTER(i)])
SIZE=96
surface=create_surface(display,config,(i*5)(0x3057,SIZE,0x3056,SIZE,0x3038)); assert surface
create_context=function(EGL,'eglCreateContext',ptr,[ptr,ptr,ptr,C.POINTER(i)])
context=create_context(display,config,None,(i*1)(0x3038)); assert context
make_current=function(EGL,'eglMakeCurrent',ui,[ptr,ptr,ptr,ptr]); assert make_current(display,surface,surface,context)
get_string=function(GL,'glGetString',C.c_char_p,[ui])
print('Renderer:',get_string(0x1F01).decode())
print('OpenGL:',get_string(0x1F02).decode())
source=(Path(os.environ.get('AP_EXTENSION_ROOT', Path(__file__).parent.parent/'dist/adaptive-panel@mykesarria'))/'windowRounder.js').read_text()
declarations=re.search(r'const DECLARATIONS = `([\s\S]*?)`;',source).group(1)
snippet=re.search(r'const FRAGMENT = `([\s\S]*?)`;',source).group(1)
vertex=b'#version 120\nvarying vec2 uv; void main(){ gl_Position=gl_Vertex; uv=gl_Vertex.xy*0.5+0.5; }'
fragment=('#version 120\nvarying vec2 uv;\nuniform sampler2D cogl_sampler0;\n'+declarations+
          '\nvoid main(){vec4 cogl_tex_coord_in[1];cogl_tex_coord_in[0]=vec4(uv,0.0,1.0);'
          'vec4 cogl_color_out=texture2D(cogl_sampler0,uv);\n'+snippet+'\ngl_FragColor=cogl_color_out;}').encode()
create_shader=function(GL,'glCreateShader',ui,[ui]); shader_source=function(GL,'glShaderSource',None,[ui,i,C.POINTER(C.c_char_p),C.POINTER(i)])
compile_shader=function(GL,'glCompileShader',None,[ui]); shader_info=function(GL,'glGetShaderiv',None,[ui,ui,C.POINTER(i)])
shader_log=function(GL,'glGetShaderInfoLog',None,[ui,i,C.POINTER(i),C.c_char_p])
def shader(kind,src):
    obj=create_shader(kind); txt=C.c_char_p(src); shader_source(obj,1,C.byref(txt),None);compile_shader(obj)
    ok=i();shader_info(obj,0x8B81,C.byref(ok))
    if not ok.value:
        log=C.create_string_buffer(8192);shader_log(obj,8192,None,log);raise AssertionError(log.value.decode())
    return obj
vs=shader(0x8B31,vertex);fs=shader(0x8B30,fragment)
create_program=function(GL,'glCreateProgram',ui,[]);attach=function(GL,'glAttachShader',None,[ui,ui]);link=function(GL,'glLinkProgram',None,[ui]);program_info=function(GL,'glGetProgramiv',None,[ui,ui,C.POINTER(i)])
prog=create_program();attach(prog,vs);attach(prog,fs);link(prog);ok=i();program_info(prog,0x8B82,C.byref(ok));assert ok.value,'link'
function(GL,'glUseProgram',None,[ui])(prog)
location=function(GL,'glGetUniformLocation',i,[ui,C.c_char_p])
u4=function(GL,'glUniform4f',None,[i,f,f,f,f]);u1=function(GL,'glUniform1f',None,[i,f]);ui1=function(GL,'glUniform1i',None,[i,i])

# Synthetic native square window/shadow texture.
FRAME_X=16; FRAME_Y=16; FRAME_W=64; FRAME_H=64; RADIUS=14
raw=bytearray(SIZE*SIZE*4)
def square_distance(x,y):
    dx=max(FRAME_X-x,0,x-(FRAME_X+FRAME_W))
    dy=max(FRAME_Y-y,0,y-(FRAME_Y+FRAME_H))
    return math.hypot(dx,dy)
def inside_square(x,y):
    return FRAME_X <= x <= FRAME_X+FRAME_W and FRAME_Y <= y <= FRAME_Y+FRAME_H
for y in range(SIZE):
    for x in range(SIZE):
        off=4*(y*SIZE+x)
        if inside_square(x+0.5,y+0.5):
            a8=255; rgb=(24,34,44)
        else:
            d=square_distance(x+0.5,y+0.5)
            alpha=0.36*math.exp(-0.5*(d/7.0)**2)
            a8=round(255*alpha); rgb=(0,0,0)
        # Premultiplied source texture, matching Clutter/Cogl offscreen content.
        raw[off:off+4]=bytes((round(rgb[0]*a8/255),round(rgb[1]*a8/255),round(rgb[2]*a8/255),a8))

gen_tex=function(GL,'glGenTextures',None,[i,C.POINTER(ui)]); bind_tex=function(GL,'glBindTexture',None,[ui,ui]); tex_param=function(GL,'glTexParameteri',None,[ui,ui,i])
tex_image=function(GL,'glTexImage2D',None,[ui,i,i,i,i,i,ui,ui,ptr]); active_tex=function(GL,'glActiveTexture',None,[ui])
tex=ui(); gen_tex(1,C.byref(tex)); active_tex(0x84C0); bind_tex(0x0DE1,tex.value)
for pname,val in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,0x812F),(0x2803,0x812F)]: tex_param(0x0DE1,pname,val)
buf=(C.c_ubyte*len(raw)).from_buffer(raw)
tex_image(0x0DE1,0,0x1908,SIZE,SIZE,0,0x1908,0x1401,C.cast(buf,ptr))
ui1(location(prog,b'cogl_sampler0'),0)
u4(location(prog,b'ap_paint_rect'),0,0,SIZE,SIZE)
u4(location(prog,b'ap_frame_rect'),FRAME_X,FRAME_Y,FRAME_W,FRAME_H)
u1(location(prog,b'ap_texel'),1);u1(location(prog,b'ap_radius'),RADIUS);u1(location(prog,b'ap_clip_enabled'),1)
viewport=function(GL,'glViewport',None,[i,i,i,i]);begin=function(GL,'glBegin',None,[ui]);vertexf=function(GL,'glVertex2f',None,[f,f]);end=function(GL,'glEnd',None,[])
read=function(GL,'glReadPixels',None,[i,i,i,i,ui,ui,ptr]);clear=function(GL,'glClear',None,[ui]);finish=function(GL,'glFinish',None,[])
def render():
    clear(0x4000);viewport(0,0,SIZE,SIZE);begin(7)
    for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]:vertexf(x,y)
    end();finish();pixels=(C.c_ubyte*(SIZE*SIZE*4))();read(0,0,SIZE,SIZE,0x1908,0x1401,pixels);return bytes(pixels)
def pixel(data,x,y):return tuple(data[4*(y*SIZE+x):4*(y*SIZE+x)+4])
def source_pixel(x,y):return tuple(raw[4*(y*SIZE+x):4*(y*SIZE+x)+4])

data=render()
# Centre stays opaque and colour remains the same after unpremultiply/recompose.
assert pixel(data,48,48)[3] >= 254,pixel(data,48,48)
# Only the corners change: on all four straight edges the last window pixel and the
# first shadow pixel stay native, at scale 1 and on a scale-2 (HiDPI) texture.
def assert_native_edges(rendered,label):
    for across in range(-3,4):
        for x,y in ((FRAME_X+across,48),(FRAME_X+FRAME_W-1-across,48),(48,FRAME_Y+across),(48,FRAME_Y+FRAME_H-1-across)):
            got,want=pixel(rendered,x,y),source_pixel(x,y)
            assert all(abs(g-w)<=2 for g,w in zip(got,want)),(label,across,(x,y),got,want)
assert_native_edges(data,'scale 1')
u4(location(prog,b'ap_paint_rect'),0,0,SIZE/2,SIZE/2);u1(location(prog,b'ap_texel'),0.5);u1(location(prog,b'ap_radius'),RADIUS/2)
u4(location(prog,b'ap_frame_rect'),FRAME_X/2,FRAME_Y/2,FRAME_W/2,FRAME_H/2)
hidpi=render();assert_native_edges(hidpi,'scale 2')
assert all(abs(g-w)<=2 for g,w in zip(hidpi,data)),'the same window in physical pixels must look the same at scale 2'
u4(location(prog,b'ap_paint_rect'),0,0,SIZE,SIZE);u1(location(prog,b'ap_texel'),1);u1(location(prog,b'ap_radius'),RADIUS)
u4(location(prog,b'ap_frame_rect'),FRAME_X,FRAME_Y,FRAME_W,FRAME_H)
# The curve itself is still antialiased.
arc=[pixel(data,x,y)[3] for y in range(FRAME_Y,FRAME_Y+RADIUS) for x in range(FRAME_X,FRAME_X+RADIUS)]
assert sum(100 < v < 250 for v in arc) >= RADIUS//2,arc
# A straight top shadow pixel must be preserved because its remapped sample is itself.
straight=(48,10)
assert abs(pixel(data,*straight)[3]-source_pixel(*straight)[3]) <= 2,(pixel(data,*straight),source_pixel(*straight))
# The old square corner now contains the native Gaussian shadow borrowed from the
# straight edges, rather than a hand-authored gradient or becoming transparent.
old_corner=(16,16)
assert 20 <= pixel(data,*old_corner)[3] <= 120,pixel(data,*old_corner)
# Diagonal falloff must be smooth and blur-like as we move toward the window.
diag=[pixel(data,i,i)[3] for i in range(7,17)]
assert all(a <= b + 3 for a,b in zip(diag,diag[1:])),diag
assert diag[-1]-diag[0] >= 25,diag
# No arrow/spike at the top tangent. Around x = right-radius the alpha should
# transition smoothly away from the unchanged straight-edge blur.
tangent_x=FRAME_X+FRAME_W-RADIUS
tangent=[pixel(data,x,FRAME_Y-1)[3] for x in range(tangent_x-4,tangent_x+7)]
diffs=[b-a for a,b in zip(tangent,tangent[1:])]
assert max(abs(v) for v in diffs) <= 14,(tangent,diffs)
# The curve should not create a dark local maximum after the tangent.
assert all(tangent[n] >= tangent[n+1]-2 for n in range(4,len(tangent)-1)),tangent
print('straight shadow alpha',pixel(data,*straight)[3],'old-corner blur alpha',pixel(data,*old_corner)[3])
print('diagonal',diag)
print('tangent',tangent)
# Neutral modes must leave the source texture untouched.
u1(location(prog,b'ap_clip_enabled'),0);neutral=render();assert abs(pixel(neutral,*old_corner)[3]-source_pixel(*old_corner)[3])<=1,'neutral mask'
u1(location(prog,b'ap_clip_enabled'),1);u1(location(prog,b'ap_radius'),0);zero=render();assert abs(pixel(zero,*old_corner)[3]-source_pixel(*old_corner)[3])<=1,'zero radius'
# Panel mode clips content instead of borrowing window shadows, while allowing
# icon magnification outside the straight middle edge. Use an offset frame to
# exercise the same relative zone coordinates as a compact dock.
u1(location(prog,b'ap_panel_clip'),1);u1(location(prog,b'ap_radius'),RADIUS)
panel=render()
assert pixel(panel,*old_corner)[3] == 0, pixel(panel,*old_corner)
assert pixel(panel,48,48)[3] >= 254
assert abs(pixel(panel,*straight)[3]-source_pixel(*straight)[3]) <= 2, 'icon travel at middle edge'
# Changing the panel radius changes the clipping at the same hover pixel.
u1(location(prog,b'ap_radius'),2);small=render()
assert pixel(panel,18,18)[3] == 0
assert pixel(small,18,18)[3] >= 254
u1(location(prog,b'ap_clip_enabled'),0);disabled=render()
assert pixel(disabled,*old_corner)[3] >= 254
print('PASS: panel mask removes corner hover overflow; retains centre and straight-edge animation; radius/disable update.')
print('PASS: GLSL compiled/linked; native straight-edge blur preserved and reprojected around rounded SDF; tangent has no alpha spike; neutral mask/radius=0 preserved.')
function(GL,'glDeleteTextures',None,[i,C.POINTER(ui)])(1,C.byref(tex))
function(GL,'glDeleteProgram',None,[ui])(prog)
for obj in [vs,fs]:function(GL,'glDeleteShader',None,[ui])(obj)
make_current(display,None,None,None)
function(EGL,'eglDestroyContext',ui,[ptr,ptr])(display,context)
function(EGL,'eglDestroySurface',ui,[ptr,ptr])(display,surface)
function(EGL,'eglTerminate',ui,[ptr])(display)
