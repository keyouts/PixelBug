(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PixelBugVoxelRigTools = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  const axes = ["x", "y", "z"];
  const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
  const reflect = (point, center) => ({ x: 2*center-point.x, y: point.y, z: point.z });
  const zero = () => ({ x: 0, y: 0, z: 0 });
  const one = () => ({ x: 1, y: 1, z: 1 });

  // Side names
  function sideName(name) {
    const value = String(name || "");
    const suffix = value.match(/^(.*?)([. _-])(left|right|l|r)$/i);
    const prefix = value.match(/^(left|right|l|r)([. _-])(.+)$/i);
    const token = suffix || prefix;
    if (!token) return null;
    const side = (suffix ? token[3] : token[1]).toLowerCase();
    const opposite = { l: "R", r: "L", left: "Right", right: "Left" }[side];
    return { side: side[0] === "l" ? "L" : "R", other: suffix ? token[1]+token[2]+opposite : opposite+token[2]+token[3] };
  }
  function uniqueNameMap(bones) {
    const names = new Map();
    for (const bone of bones) {
      const key = bone.name.toLowerCase();
      names.set(key, names.has(key) ? null : bone);
    }
    return names;
  }
  function pairsFor(bones, joints, center) {
    const names = uniqueNameMap(bones), byJoint = new Map(joints.map(joint => [joint.id,joint.position])), pairs = new Map();
    for (const bone of bones) {
      const side = sideName(bone.name);
      const other = side && names.get(side.other.toLowerCase());
      if (other && names.get(bone.name.toLowerCase()) === bone && sideName(other.name)?.other.toLowerCase() === bone.name.toLowerCase()) pairs.set(bone.id,other.id);
      else if (!side && [bone.headJointId,bone.tailJointId].every(id => Math.abs((byJoint.get(id)?.x ?? Infinity)-center)<0.001)) pairs.set(bone.id,bone.id);
    }
    return pairs;
  }

  // Branch duplication
  function mirrorBranch(model, selectedId, center = model.width/2) {
    const { bones, joints, ikChains = [] } = model.armature;
    const byId = new Map(bones.map(bone => [bone.id,bone]));
    const byJoint = new Map(joints.map(joint => [joint.id,joint.position]));
    const byPart = new Map(model.parts.map(part => [part.id,part]));
    const names = uniqueNameMap(bones);
    const selected = byId.get(selectedId);
    if (!selected) return { reason: "Select a bone first." };
    const branch = [], visited = new Set();
    const visit = bone => {
      if (visited.has(bone.id)) return;
      visited.add(bone.id); branch.push(bone);
      bones.filter(child => child.parentBoneId === bone.id).forEach(visit);
    };
    visit(selected);
    const rootSide = sideName(selected.name)?.side || (byJoint.get(selected.tailJointId)?.x < center ? "L" : "R");
    if (Math.abs((byJoint.get(selected.tailJointId)?.x ?? center)-center)<0.001 && !sideName(selected.name)) return { reason: "Select a side branch, not a center bone." };
    if (model.parts.length+branch.length>64) return { reason: "Mirroring would exceed the 64-part limit." };
    const parent = byId.get(selected.parentBoneId), head = byJoint.get(selected.headJointId);
    let mirroredParent = null;
    if (!head) return { reason: "The branch has a missing head joint." };
    if (parent) {
      const opposite = sideName(parent.name);
      mirroredParent = opposite ? names.get(opposite.other.toLowerCase()) : parent;
      if (!mirroredParent || !byJoint.get(mirroredParent.tailJointId) || distance(reflect(head,center),byJoint.get(mirroredParent.tailJointId))>0.001) return { reason: "Mirror the parent branch first; its attachment must be symmetrical." };
    }
    const usedNames = new Set(model.parts.map(part=>part.name.toLowerCase())), ids = new Set(model.parts.map(part=>part.id));
    const mapping = new Map(), additions = [], renames = [];
    for (const bone of branch) {
      const part = byPart.get(bone.partId), tail = byJoint.get(bone.tailJointId), sourceHead = byJoint.get(bone.headJointId);
      if (!part || !tail || !sourceHead || part.locked) return { reason: "Unlock the branch and check its joints before mirroring." };
      const pivot = reflect(tail,center);
      if (pivot.x<0 || pivot.x>model.width || pivot.y<0 || pivot.y>model.height || pivot.z<0 || pivot.z>model.depth) return { reason: "The mirrored branch would fall outside the model." };
      const currentSide = sideName(bone.name);
      if (currentSide && currentSide.side !== rootSide) return { reason: "The branch contains mixed side names. Select a smaller branch." };
      const base = bone.name.slice(0,30);
      const sourceName = currentSide ? bone.name : base+"."+rootSide;
      const name = currentSide ? currentSide.other : base+"."+(rootSide==="L"?"R":"L");
      if (name.length>32 || names.get(bone.name.toLowerCase())!==bone || usedNames.has(name.toLowerCase()) || (!currentSide && usedNames.has(sourceName.toLowerCase()))) return { reason: "A matching or ambiguous bone name already exists. Nothing was changed." };
      usedNames.add(name.toLowerCase()); usedNames.add(sourceName.toLowerCase());
      if (!currentSide) renames.push({ partId:part.id,name:sourceName });
      const stem = ("mirror-"+part.id).slice(0,29);
      let id=stem, n=2;
      while(ids.has(id)) id=stem+"-"+n++;
      ids.add(id);
      const parentId = bone.id===selected.id ? mirroredParent?.partId || "" : mapping.get(bone.parentBoneId)?.part.id;
      const newPart = { ...part,id,name,parentId,pivot,rigHead:parentId ? null : reflect(sourceHead,center),translation:zero(),rotation:zero(),scale:one() };
      const item = { sourceId:bone.id, boneId:"bone-"+id, part:newPart, roll:bone.roll, bindRadius:bone.bindRadius, deform:bone.deform, ...(bone.rotationLimits ? { rotationLimits:Object.fromEntries(Object.entries(bone.rotationLimits).map(([axis,range])=>[axis,axis==="x"?{...range}:{min:-range.max,max:-range.min}])) } : {}) };
      mapping.set(bone.id,item); additions.push(item);
    }
    const chains = ikChains.filter(chain=>mapping.has(chain.upperBoneId)&&mapping.has(chain.endBoneId)).map(chain=>({
      upperBoneId:mapping.get(chain.upperBoneId).boneId,
      endBoneId:mapping.get(chain.endBoneId).boneId,
      footBoneId:mapping.get(chain.footBoneId)?.boneId || "",
      target:reflect(chain.target,center), pole:reflect(chain.pole,center), ...(chain.enabled===false?{enabled:false}:{})
    }));
    if (ikChains.length+chains.length>32) return { reason: "Mirroring would exceed the IK chain limit." };
    return { additions, renames, chains, selectedId:additions[0].boneId };
  }

  // Rotation reflection
  const orientation = matrix => matrix.map((value,index)=>index>=12&&index<15?0:value);
  const reflection = [-1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  function reflectedRoll(source, target) {
    const desired = [source[0],-source[1],-source[2]];
    const dot = column => desired.reduce((sum,v,i)=>sum+v*target[column*4+i],0);
    return Math.atan2(-dot(2),dot(0))*180/Math.PI;
  }
  function reflectedPose(part, sourceRest, targetRest, math) {
    const { multiply,inverse,rotation,euler } = math;
    const change = multiply(inverse(orientation(targetRest)),multiply(reflection,orientation(sourceRest)));
    const transformed = multiply(change,multiply(rotation(part.rotation),inverse(change)));
    const translation = Object.fromEntries(axes.map((axis,row)=>[axis,axes.reduce((sum,key,col)=>sum+change[col*4+row]*part.translation[key],0)]));
    return { translation, rotation:euler(transformed), scale:{...part.scale} };
  }

  // Pose swapping
  function flipPose(model, rest, math, center = model.width/2) {
    const { bones,joints,ikChains=[] } = model.armature;
    const pairs = pairsFor(bones,joints,center), byId=new Map(bones.map(bone=>[bone.id,bone])), byPart=new Map(model.parts.map(part=>[part.id,part]));
    const unlocked = id => !byPart.get(byId.get(id)?.partId)?.locked;
    const copyChains = new Map(), blocked = new Set();
    for (const chain of ikChains) {
      const other = ikChains.find(item=>item.endBoneId===pairs.get(chain.endBoneId)&&item.upperBoneId===pairs.get(chain.upperBoneId)&&(!chain.footBoneId&&!item.footBoneId || pairs.get(chain.footBoneId)===item.footBoneId));
      const ids=[chain.upperBoneId,chain.endBoneId,chain.footBoneId].filter(Boolean);
      if (!other || !ids.every(id=>unlocked(id)&&unlocked(pairs.get(id)))) {
        ids.forEach(id=>{blocked.add(id);blocked.add(pairs.get(id));});
      } else copyChains.set(other.endBoneId,{target:reflect(chain.target,center),pole:reflect(chain.pole,center),...(chain.enabled===false?{enabled:false}:{enabled:undefined})});
    }
    const updates=[];
    for (const [sourceId,targetId] of pairs) {
      const source=byPart.get(byId.get(sourceId)?.partId), target=byPart.get(byId.get(targetId)?.partId);
      if (!source || !target || source.locked || target.locked || blocked.has(sourceId) || blocked.has(targetId) || !rest.get(sourceId) || !rest.get(targetId)) continue;
      updates.push({partId:target.id,...reflectedPose(source,rest.get(sourceId),rest.get(targetId),math)});
    }
    const chains=ikChains.map(chain=>blocked.has(chain.endBoneId)?chain:{...chain,...copyChains.get(chain.endBoneId)});
    return { updates, chains, paired:updates.filter(update=>sideName(byPart.get(update.partId)?.name)).length };
  }

  // Ring dragging
  function ringAngle(handle, start, point) {
    const dx=point.x-start.x,dy=point.y-start.y;
    const { center,u,v,tangent }=handle;
    const determinant=u.x*v.y-u.y*v.x;
    const magnitude=Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y);
    if (magnitude>1 && Math.abs(determinant)>magnitude*0.16) {
      const angle=p=>{
        const x=p.x-center.x,y=p.y-center.y;
        return Math.atan2((u.x*y-u.y*x)/determinant,(x*v.y-y*v.x)/determinant);
      };
      let delta=angle(point)-angle(start);
      if(delta>Math.PI)delta-=2*Math.PI;
      if(delta<-Math.PI)delta+=2*Math.PI;
      return delta*180/Math.PI;
    }
    const fallback=Math.hypot(u.x,u.y)>Math.hypot(v.x,v.y)?u:v;
    const direction=Math.hypot(tangent.x,tangent.y)>4?tangent:fallback;
    const squared=direction.x*direction.x+direction.y*direction.y;
    return squared>1 ? Math.max(-180,Math.min(180,(dx*direction.x+dy*direction.y)/squared*180/Math.PI)) : 0;
  }
  return { sideName, pairsFor, mirrorBranch, reflectedRoll, reflectedPose, flipPose, ringAngle };
});
