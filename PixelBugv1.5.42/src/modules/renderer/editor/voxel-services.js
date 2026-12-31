const {
  voxelMeshGeometry, voxelMeshFormats, voxelRigExports
} = (() => {
  // Module state
  let voxelMeshGeometryController;
  let voxelMeshFormatsController;
  let voxelRigExportsController;

  function voxelMeshGeometry() {
    return voxelMeshGeometryController ||= window.PixelBugVoxelMeshGeometry.create({
      voxelModeSurfaceFaceDescriptors, voxelModeParts, voxelModel, voxelModeBoneById, voxelModeBoneTransformPoint, voxelModePartTransformPoint
    });
  }
  function voxelMeshFormats() {
    return voxelMeshFormatsController ||= window.PixelBugVoxelMeshFormats.create({
      syncVoxelModelFromMap, voxelModeGreedyQuads, voxelModeMaterialName, voxelModeQuadExportPoints, hexToRgb, voxelModeSurfaceFaceDescriptors, voxelModeTriangleNormal, voxelModel, voxelModeSortedCubes
    });
  }
  function voxelRigExports() {
    return voxelRigExportsController ||= window.PixelBugVoxelRigExport.create({
      VoxelFeatures, voxelModeMatrixRotation, voxelModeCleanPartName, voxelModeParts, voxelModeArmatureBones, voxelModeMap, voxelModeBoneByPartId, voxelModeKey, voxelModel, VoxelWeighting, isHexColor, hexToRgb, voxelModeMaterialName, voxelModeArmature, voxelModeSortedCubes, VOXEL_MODE_MATERIALS, voxelModeCubeInfluences, voxelModeBoneById, bytesToBase64, voxelModeArmatureParts, voxelModePartById, voxelModeArmatureJoints, voxelModeMatrixIdentity, voxelModeBoneRestMatrix, voxelModeBoneMatrices, voxelModeMatrixMultiply, voxelModeMatrixInverse, voxelModeBonePoseMatrix, voxelModeQuadEditorPoints, voxelModeTriangleNormal, alignVoxelBytes, voxelModeMatrixTranslation, voxelModeMatrixScale, voxelModeAnimationFrames, voxelModeGlbBytes
    });
  }

  return {
    voxelMeshGeometry, voxelMeshFormats, voxelRigExports
  };
})();
