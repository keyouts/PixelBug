const {
  syncPlayPreferencesHelp, updatePlayPreferences
} = (() => {
  function syncPlayPreferencesHelp(){
    const voxel=isPlayVoxelWorld(),controls=playInputPreferences.helpText(playPreferences,voxel);
    const help=$("#play-canvas-help"),stageNote=$("#play-stage-controls-note");
    const edit=voxel?"Choose a height layer and paint or erase cells. Place touch triggers or characters on selected cells. Alt-drag or middle-drag to orbit while editing; drag to orbit while running. ":"Click empty space to position an object. Click an object to select and drag it while editing. ";
    if(help)help.textContent=edit+controls+" Tab to leave the canvas and reach the game tools.";
    if(stageNote)stageNote.textContent=controls+(voxel?" Drag to orbit.":"");
  }
  function updatePlayPreferences(value){
    playPreferences=playInputPreferences.preferences(value);
    playKeys={};
    syncPlayPreferencesHelp();
    syncPlayVoxelTurntable();
    return playInputPreferences.savePreferences(window,"editor",playPreferences);
  }

  return {
    syncPlayPreferencesHelp, updatePlayPreferences
  };
})();
