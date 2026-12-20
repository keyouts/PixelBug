(() => {
  "use strict";
  // Shader lifecycle
  function shader(gl,type,source) {
    const item=gl.createShader(type);if(!item)return null;
    gl.shaderSource(item,source);gl.compileShader(item);
    if(!gl.getShaderParameter(item,gl.COMPILE_STATUS)){gl.deleteShader(item);return null;}
    return item;
  }
  function create(canvas) {
    if(!canvas)return null;
    const gl=canvas.getContext("webgl2",{alpha:true,antialias:true,depth:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
    if(!gl||gl.isContextLost())return null;
    const vertex=shader(gl,gl.VERTEX_SHADER,`#version 300 es
in vec3 aPosition;
in vec4 aColor;
out vec4 vColor;
void main(){gl_Position=vec4(aPosition,1.0);vColor=aColor;}`);
    const fragment=shader(gl,gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;
in vec4 vColor;
out vec4 outColor;
void main(){outColor=vColor;}`);
    let program=null,buffer=null,ready=false;
    try {
      if(!vertex||!fragment)return null;
      program=gl.createProgram();if(!program)return null;
      gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
      const position=gl.getAttribLocation(program,"aPosition"),color=gl.getAttribLocation(program,"aColor");
      if(position<0||color<0)return null;
      buffer=gl.createBuffer();if(!buffer)return null;
      ready=true;return {gl,program,buffer,position,color};
    } finally {
      if(vertex)gl.deleteShader(vertex);if(fragment)gl.deleteShader(fragment);
      if(!ready){if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);}
    }
  }
  // Buffer rendering
  function clear(state) {
    if(!state||state.gl.isContextLost())return false;
    const {gl}=state;gl.viewport(0,0,gl.canvas.width,gl.canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);return true;
  }
  function draw(state,vertices,mode) {
    if(!state||!vertices.length||state.gl.isContextLost())return;
    const {gl,program,buffer,position,color}=state;
    gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,3,gl.FLOAT,false,28,0);
    gl.enableVertexAttribArray(color);gl.vertexAttribPointer(color,4,gl.FLOAT,false,28,12);
    gl.drawArrays(mode,0,vertices.length/7);
  }
  function dispose(state) {if(!state)return;const {gl,program,buffer}=state;if(!gl.isContextLost()){gl.deleteBuffer(buffer);gl.deleteProgram(program);}}
  const api=Object.freeze({create,clear,draw,dispose});
  if(typeof globalThis!=="undefined")globalThis.PixelBugVoxelPreviewGpu=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})();
