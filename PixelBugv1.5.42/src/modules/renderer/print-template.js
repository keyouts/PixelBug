(() => {
  "use strict";
  // Import limits
  const MAX_IMAGE_BYTES=32*1024*1024,MAX_PSD_BYTES=128*1024*1024;
  const isPsd=file=>/\.psd$/i.test(file?.name||"")||file?.type==="application/vnd.adobe.photoshop";
  // Raster preflight
  function checkRasterHeader(bytes,checkSize) {
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(bytes.length>=24&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)&&v.getUint32(12)===0x49484452) checkSize(v.getUint32(16),v.getUint32(20));
    else if(bytes.length>=10&&String.fromCharCode(...bytes.subarray(0,6)).match(/^GIF8[79]a$/)) checkSize(v.getUint16(6,true),v.getUint16(8,true));
  }
  async function load(file,{document,Image,ImageData,URL,decodePsd,checkSize}) {
    const psd=isPsd(file);
    if(!Number.isSafeInteger(file?.size)||file.size<1||file.size>(psd?MAX_PSD_BYTES:MAX_IMAGE_BYTES))throw new RangeError("Print template exceeds the file size limit or is empty.");
    if(psd){
      const result=await decodePsd(await file.arrayBuffer()),width=Number(result?.width),height=Number(result?.height);
      checkSize(width,height);
      const rgba=result?.rgba instanceof Uint8Array?result.rgba:new Uint8Array(result?.rgba||0);
      if(rgba.byteLength!==width*height*4)throw new Error("The PSD image data is invalid.");
      const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d");if(!ctx)throw new Error("The PSD canvas could not be created.");
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer,rgba.byteOffset,rgba.byteLength),width,height),0,0);return canvas;
    }
    if(typeof file.slice==="function") checkRasterHeader(new Uint8Array(await file.slice(0,24).arrayBuffer()),checkSize);
    const url=URL.createObjectURL(file);
    try {
      const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("The template image format is not supported."));img.src=url;});
      checkSize(image.naturalWidth||image.width,image.naturalHeight||image.height);return image;
    } finally {URL.revokeObjectURL(url);}
  }
  const api=Object.freeze({load,isPsd,checkRasterHeader,MAX_IMAGE_BYTES,MAX_PSD_BYTES});
  if(typeof globalThis!=="undefined")globalThis.PixelBugPrintTemplate=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})();
