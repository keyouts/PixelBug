const { bindVoxelMotionTrailControls, updateVoxelMotionTrailControls, drawVoxelModeMotionTrail } = (() => {
  // Trail settings
  let cached = null;
  let boneOptions = "";
  const fields = {bone:"voxel-motion-trail-bone",toggle:"voxel-motion-trail-toggle",status:"voxel-motion-trail-status",play:"voxel-motion-trail-play"};
  const field = name => document.getElementById(fields[name]);
  function reportTrail(message) {
    const output=field("status");
    if(output && output.textContent!==message) output.textContent=message;
  }
  function updateVoxelMotionTrailControls() {
    const select = field("bone"), toggle = field("toggle"), play=field("play");
    if (!select || !toggle) return;
    const bones = voxelModeArmatureBones();
    const signature = JSON.stringify(bones.map(bone=>[bone.id,bone.name]));
    if (signature !== boneOptions) {
      const previous = select.value;
      select.replaceChildren(new Option("Selected bone",""),...bones.map(bone=>new Option(bone.name,bone.id)));
      select.value = bones.some(bone=>bone.id===previous) ? previous : "";
      boneOptions = signature;
    }
    select.disabled = !toggle.checked || !bones.length;
    if(play) {
      play.disabled=!voxelModeAnimationFrames().length;
      play.textContent=voxelModeAnimationPlaying?"Stop":"Play";
      play.setAttribute("aria-label",voxelModeAnimationPlaying?"Stop animation preview":"Play animation preview");
      play.setAttribute("aria-pressed",String(voxelModeAnimationPlaying));
    }
    if(!toggle.checked) reportTrail("Off · recorded bone-tip path");
  }
  function bindVoxelMotionTrailControls() {
    for (const name of ["toggle","bone"]) field(name)?.addEventListener("change",()=>{
      cached=null;
      updateVoxelMotionTrailControls();
      if (!voxelModeAnimationPlaying) drawVoxelModePreview();
    });
    field("play")?.addEventListener("click",()=>toggleVoxelModeAnimationPreview());
    document.addEventListener("pixelbug:voxel-workspace-opened",event=>{
      if(event.detail?.name==="animation") updateVoxelMotionTrailControls();
    });
  }
  // Trail points
  function trailPoints(model,bone) {
    const frames=voxelModeAnimationFrames(), tail=voxelModeBoneJoint(bone.tailJointId)?.position;
    if(!tail || frames.length<2) return [];
    const poses=frames.map(frame=>frame.poses);
    const signature=JSON.stringify([bone.id,model.animationInterpolation,model.animationLoopMode,frames.map(frame=>frame.curve || null),model.armature?.joints,model.armature?.bones]);
    if(cached?.model===model && cached.signature===signature && cached.poses.length===poses.length && poses.every((pose,index)=>pose===cached.poses[index])) return cached.points;
    const limits=voxelModeArmatureBones().filter(item=>item.rotationLimits);
    const points=VoxelFeatures.poseTrailSamples(frames,model.animationLoopMode,model.animationInterpolation).map(sample=>{
      if(!sample) return null;
      let snapshot=sample.poses;
      if(limits.length){
        snapshot={...snapshot};
        for(const item of limits){
          const pose=snapshot[item.partId] || {};
          const rotation={...pose.rotation};
          for(const [axis,range] of Object.entries(item.rotationLimits)) rotation[axis]=Math.max(range.min,Math.min(range.max,Number(rotation[axis])||0));
          snapshot[item.partId]={...pose,rotation};
        }
      }
      const matrix=voxelModeBoneMatrices(true,snapshot).skin.get(bone.id);
      if(!matrix) return null;
      const point={x:matrix[0]*tail.x+matrix[4]*tail.y+matrix[8]*tail.z+matrix[12],y:matrix[1]*tail.x+matrix[5]*tail.y+matrix[9]*tail.z+matrix[13],z:matrix[2]*tail.x+matrix[6]*tail.y+matrix[10]*tail.z+matrix[14]};
      return [point.x,point.y,point.z].every(Number.isFinite) ? {...point,key:sample.key,index:sample.index} : null;
    });
    cached={model,signature,poses,points};
    return points;
  }
  // Trail overlay
  function drawVoxelModeMotionTrail(transform,model,angle) {
    if (typeof voxelToolWorkspaceOverlay==="undefined" || voxelToolWorkspaceOverlay?.hidden || voxelToolWorkspaceOverlay?.dataset.activeWorkspace!=="animation" || !field("toggle")?.checked) return;
    if (voxelModePoseFastPreview) { reportTrail("Paused while posing"); return; }
    const bone=voxelModeBoneById(field("bone")?.value || model.armature?.activeBoneId);
    if(!bone) { reportTrail("Select a bone to trace"); return; }
    const world=trailPoints(model,bone);
    const keys=new Set(world.filter(point=>point?.key).map(point=>point.index));
    if(keys.size<2) { reportTrail(bone.name+" · Record at least two pose keys"); return; }
    const project=point=>voxelModeScreenPoints([voxelModeIsoPoint(point.x,point.y,point.z,model,24,13,17,angle)],transform)[0];
    const points=world.map(point=>point?{...project(point),key:point.key,index:point.index}:null);
    const valid=points.filter(Boolean), first=valid[0], firstWorld=world.find(Boolean);
    const moving=world.some(point=>point && Math.hypot(point.x-firstWorld.x,point.y-firstWorld.y,point.z-firstWorld.z)>.001);
    const ctx=voxelModePreviewCtx, color="#ff3984", dark="#181018", light="#fff";
    const ratio=Math.max(1,Math.min(2,ctx.canvas?.width/Math.max(1,ctx.canvas?.clientWidth)||1));
    const spread=valid.some(point=>Math.hypot(point.x-first.x,point.y-first.y)>8*ratio);
    const tail=voxelModeBoneJoint(bone.tailJointId)?.position;
    const live=tail ? project(voxelModeBoneTransformPoint(tail,bone.id,model.rigPreview!==false)) : null;
    const outside=ctx.canvas && valid.every(point=>point.x<0 || point.y<0 || point.x>ctx.canvas.width || point.y>ctx.canvas.height);
    const detail=model.rigPreview===false?"Preview Pose is off; recorded path shown":outside?"Path outside view; reset camera":!moving?"Tip stationary; ring marks position":!spread?"Path overlaps in this view; orbit or zoom":"Pink path · white key dots · current ring";
    reportTrail(bone.name+" · "+keys.size+" keys · "+detail);
    ctx.save();
    ctx.lineJoin="round";
    ctx.lineCap="round";
    const stroke=(width,ink)=>{
      ctx.lineWidth=width*ratio; ctx.strokeStyle=ink; ctx.beginPath();
      let started=false;
      for(const point of points){
        if(!point){started=false;continue;}
        if(started)ctx.lineTo(point.x,point.y);else ctx.moveTo(point.x,point.y);
        started=true;
      }
      ctx.stroke();
    };
    if(model.animationInterpolation==="step")ctx.setLineDash([8*ratio,5*ratio]);
    stroke(8,dark);
    stroke(4.5,color);
    ctx.setLineDash([]);
    const drawn=[];
    for(const point of points){
      if(!point?.key || drawn.some(other=>Math.hypot(point.x-other.x,point.y-other.y)<4*ratio))continue;
      drawn.push(point);
      ctx.beginPath();ctx.arc(point.x,point.y,4.5*ratio,0,Math.PI*2);
      ctx.fillStyle=light;ctx.fill();ctx.strokeStyle=dark;ctx.lineWidth=2*ratio;ctx.stroke();
    }
    if(live && Number.isFinite(live.x) && Number.isFinite(live.y)) {
      ctx.beginPath();ctx.arc(live.x,live.y,10*ratio,0,Math.PI*2);
      ctx.strokeStyle=dark;ctx.lineWidth=6*ratio;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=3.5*ratio;ctx.stroke();
    }
    ctx.restore();
  }
  return { bindVoxelMotionTrailControls, updateVoxelMotionTrailControls, drawVoxelModeMotionTrail };
})();
