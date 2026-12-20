const {
  exportVoxelPNG, canvasFramePixels, exportVoxelTurntableGIF, exportVoxelOBJ, voxelPixelsForFrame,
  exportVoxelNodesJSON, exportVoxelGreaseJSON, exportBlenderPack
} = (() => {
  // Image export
  async function exportVoxelPNG() {
    drawVoxelPreview();
    await saveBase64("Export Voxel Preview", "pixel-bug-voxel-preview.png", "PNG Image", "png", dataUrlBase64(voxelCanvas.toDataURL("image/png")));
  }
  function gifSafeHex(r, g, b) {
    const rr = Math.max(0, Math.min(255, r)) & 0xe0;
    const gg = Math.max(0, Math.min(255, g)) & 0xe0;
    const bb = Math.max(0, Math.min(255, b)) & 0xc0;
    return `#${[rr, gg, bb].map(value => value.toString(16).padStart(2, "0")).join("")}`;
  }
  function canvasFramePixels(sourceCanvas, scale) {
    const tiny = document.createElement("canvas");
    tiny.width = Math.max(1, Math.round(sourceCanvas.width * scale));
    tiny.height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const tx = tiny.getContext("2d", { alpha: false });
    tx.imageSmoothingEnabled = false;
    tx.fillStyle = "#111111";
    tx.fillRect(0, 0, tiny.width, tiny.height);
    tx.drawImage(sourceCanvas, 0, 0, tiny.width, tiny.height);
    const data = tx.getImageData(0, 0, tiny.width, tiny.height).data;
    const pixels = [];
    for (let y = 0; y < tiny.height; y++) {
      const row = [];
      for (let x = 0; x < tiny.width; x++) {
        const i = (y * tiny.width + x) * 4;
        row.push(gifSafeHex(data[i], data[i + 1], data[i + 2]));
      }
      pixels.push(row);
    }
    return pixels;
  }
  function canvasFramePNG(sourceCanvas, scale) {
    const frame = document.createElement("canvas");
    frame.width = Math.max(1, Math.round(sourceCanvas.width * scale));
    frame.height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const fx = frame.getContext("2d", { alpha: false });
    fx.imageSmoothingEnabled = false;
    fx.fillStyle = "#111111";
    fx.fillRect(0, 0, frame.width, frame.height);
    fx.drawImage(sourceCanvas, 0, 0, frame.width, frame.height);
    return frame;
  }
  async function exportVoxelTurntableGIF() {
    const oldY = voxelRotationYInput.value;
    const frames = [];
    const scale = 0.5;
    for (let i = 0; i < 16; i++) {
      voxelRotationYInput.value = String(Math.round(i * 360 / 16));
      drawVoxelPreview();
      frames.push({ pixels: canvasFramePixels(voxelCanvas, scale), delay: 7 });
    }
    voxelRotationYInput.value = oldY;
    drawVoxelPreview();
    const w = frames[0]?.pixels[0]?.length || Math.round(voxelCanvas.width * scale);
    const h = frames[0]?.pixels.length || Math.round(voxelCanvas.height * scale);
    const gifBytes = encodeGif(frames, w, h, { transparent: false, palette: "rgb332" });
    await saveBase64("Export Voxel Turntable", "pixel-bug-voxel-turntable.gif", "GIF Image", "gif", bytesToBase64(gifBytes));
  }
  // Model export
  function safeMaterialName(color) {
    return `mat_${color.replace("#", "")}`;
  }
  function objVertexLine(vertex) {
    return `v ${vertex.x.toFixed(4)} ${vertex.y.toFixed(4)} ${vertex.z.toFixed(4)}`;
  }
  function objFaceLine(indices) {
    return `f ${indices.join(" ")}`;
  }
  function voxelCubeGeometry(cube, size, vertexStart) {
    const x0 = cube.x - size / 2;
    const x1 = x0 + (cube.w || 1);
    const y0 = size / 2 - cube.y;
    const y1 = y0 - (cube.h || 1);
    const z0 = cube.z || 0;
    const z1 = z0 + cube.depth;
    const vertices = [
      { x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x0, y: y1, z: z0 },
      { x: x0, y: y0, z: z1 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 }
    ];
    const faces = [
      [1, 2, 3, 4], [5, 8, 7, 6], [1, 5, 6, 2],
      [2, 6, 7, 3], [3, 7, 8, 4], [4, 8, 5, 1]
    ].map(face => face.map(index => index + vertexStart - 1));
    return { vertices, faces };
  }
  function buildVoxelOBJ() {
    const size = voxelPreviewSize();
    const pixels = voxelPixels().filter(cube => cube.color && isHexColor(cube.color));
    const usedColors = new Set();
    const obj = ["# Pixel Bug voxel model", "mtllib pixel-bug-voxel-model.mtl", "o PixelBugVoxel"];
    let vertexStart = 1;
    pixels.forEach((cube, index) => {
      const colorValue = cube.color.toLowerCase();
      usedColors.add(colorValue);
      const geometry = voxelCubeGeometry({ ...cube, color: colorValue }, size, vertexStart);
      obj.push(`g voxel_${index + 1}`);
      obj.push(`usemtl ${safeMaterialName(colorValue)}`);
      geometry.vertices.forEach(vertex => obj.push(objVertexLine(vertex)));
      geometry.faces.forEach(face => obj.push(objFaceLine(face)));
      vertexStart += geometry.vertices.length;
    });
    const mtl = ["# Pixel Bug voxel materials"];
    [...usedColors].sort().forEach(color => {
      const [r, g, b] = hexToRgb(color);
      mtl.push(`newmtl ${safeMaterialName(color)}`);
      mtl.push(`Kd ${(r / 255).toFixed(4)} ${(g / 255).toFixed(4)} ${(b / 255).toFixed(4)}`);
      mtl.push("Ka 0.0000 0.0000 0.0000");
      mtl.push("Ks 0.1200 0.1200 0.1200");
      mtl.push("Ns 24.0000");
      mtl.push("");
    });
    return { obj: `${obj.join("\n")}\n`, mtl: `${mtl.join("\n")}\n` };
  }
  async function exportVoxelOBJ() {
    const model = buildVoxelOBJ();
    const res = await window.pixelBug.saveFile({
      title: "Export 3D Voxel Model",
      defaultPath: "pixel-bug-voxel-model.obj",
      filters: [{ name: "Wavefront OBJ", extensions: ["obj"] }],
      data: model.obj,
      extraFiles: [{ filename: "pixel-bug-voxel-model.mtl", data: model.mtl }]
    });
    setStatus(res.ok ? "3D voxel model exported with MTL." : "Save cancelled.");
  }
  // Blender export
  function voxelExportMetadata(kind) {
    return {
      type: kind,
      app: "Pixel Bug",
      appVersion: "1.5.41",
      version: "1.0",
      canvasSize: state.size,
      previewSize: voxelPreviewSize(),
      previewStep: voxelPreviewStep(),
      voxelDepth: Number(voxelDepthInput.value),
      depthMode: voxelDepthModeSelect.value,
      mergedGeometry: voxelMergeInput.checked,
      exportedAt: new Date().toISOString()
    };
  }
  function voxelPixelsForFrame(sourceFrame) {
    const step = voxelPreviewStep();
    const baseDepth = Number(voxelDepthInput.value);
    const frameIndex = state.frames.indexOf(sourceFrame);
    const layers = sourceFrame.layers.map((item, index) => ({ item, pixels: layerPlayablePixels(item, frameIndex >= 0 ? frameIndex : null, index) }));
    const mode = voxelDepthModeSelect.value;
    const cubes = [];

    if (mode === "layers") {
      const visibleLayers = layers.filter(record => record.item.visible);
      const slice = voxelLayerThickness(visibleLayers.length, baseDepth);
      visibleLayers.forEach((record, layerIndex) => {
        for (let y = 0; y < projectHeight(); y += step) {
          for (let x = 0; x < projectWidth(); x += step) {
            const colorValue = voxelSampleColor(record.pixels, x, y, step);
            if (!colorValue) continue;
            cubes.push({ x: Math.floor(x / step), y: Math.floor(y / step), z: layerIndex * slice, w: 1, h: 1, color: colorValue, depth: slice });
          }
        }
      });
    } else {
      const source = new Map();
      layers.forEach(record => {
        if (!record.item.visible) return;
        for (let y = 0; y < projectHeight(); y += step) {
          for (let x = 0; x < projectWidth(); x += step) {
            const colorValue = voxelSampleColor(record.pixels, x, y, step);
            if (!colorValue) continue;
            source.set(`${Math.floor(x / step)},${Math.floor(y / step)}`, {
              x: Math.floor(x / step),
              y: Math.floor(y / step),
              z: 0,
              w: 1,
              h: 1,
              color: colorValue,
              depth: mode === "landscape" ? voxelLandscapeDepth(colorValue, baseDepth) : mode === "brightness" || mode === "brightness-reverse" ? voxelBrightnessDepth(colorValue, baseDepth, mode === "brightness-reverse") : baseDepth
            });
          }
        }
      });
      cubes.push(...source.values());
    }

    return voxelMergeInput.checked ? mergeVoxelRects(cubes) : cubes;
  }
  function blenderVoxelCubes(sourceFrame = frame()) {
    const size = voxelPreviewSize();
    return voxelPixelsForFrame(sourceFrame).filter(cube => cube.color && isHexColor(cube.color)).map((cube, index) => {
      const w = cube.w || 1;
      const h = cube.h || 1;
      const depth = cube.depth || 1;
      const x0 = cube.x - size / 2;
      const y0 = size / 2 - cube.y;
      const z0 = cube.z || 0;
      return {
        id: index + 1,
        x: cube.x,
        y: cube.y,
        z: cube.z || 0,
        w,
        h,
        depth,
        color: cube.color.toLowerCase(),
        position: [x0 + w / 2, y0 - h / 2, z0 + depth / 2],
        scale: [w, h, depth]
      };
    });
  }
  function blenderAnimationFrames() {
    return state.frames.map((item, index) => ({
      index,
      duration: item.duration,
      cubes: blenderVoxelCubes(item)
    }));
  }
  function buildVoxelNodesJSON() {
    const cubes = blenderVoxelCubes();
    const palette = [...new Set(cubes.map(cube => cube.color))].sort();
    return JSON.stringify({
      ...voxelExportMetadata("pixelbug-geometry-nodes"),
      description: "Point-style voxel data for Blender Geometry Nodes import.",
      attributes: {
        position: "Center position in Blender units.",
        scale: "Per-instance cube scale in Blender units.",
        color: "Hex color for material or color attribute."
      },
      palette,
      activeFrame: state.activeFrame,
      frames: blenderAnimationFrames(),
      cubes
    }, null, 2);
  }
  async function exportVoxelNodesJSON() {
    const res = await window.pixelBug.saveFile({
      title: "Export Blender Geometry Nodes Data",
      defaultPath: "pixel-bug-geometry-nodes.json",
      filters: [{ name: "Blender Geometry Nodes JSON", extensions: ["json"] }],
      data: buildVoxelNodesJSON()
    });
    setStatus(res.ok ? "Geometry Nodes JSON exported." : "Save cancelled.");
  }
  // Grease export
  function cubeGreaseStroke(cube) {
    const x0 = cube.position[0] - cube.scale[0] / 2;
    const x1 = cube.position[0] + cube.scale[0] / 2;
    const y0 = cube.position[1] - cube.scale[1] / 2;
    const y1 = cube.position[1] + cube.scale[1] / 2;
    const z = cube.z + cube.depth + 0.02;
    return {
      id: cube.id,
      color: cube.color,
      fill: cube.color,
      points: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, z]]
    };
  }
  function buildVoxelGreaseJSON() {
    const cubes = blenderVoxelCubes();
    const strokes = cubes.map(cubeGreaseStroke);
    const frames = blenderAnimationFrames().map(item => ({
      index: item.index,
      duration: item.duration,
      strokes: item.cubes.map(cubeGreaseStroke)
    }));
    return JSON.stringify({
      ...voxelExportMetadata("pixelbug-grease-pencil"),
      description: "Flat top-face strokes for Blender Grease Pencil tracing, inking, or 2.5D cleanup.",
      activeFrame: state.activeFrame,
      frames,
      strokes
    }, null, 2);
  }
  async function exportVoxelGreaseJSON() {
    const res = await window.pixelBug.saveFile({
      title: "Export Blender Grease Pencil Data",
      defaultPath: "pixel-bug-grease-pencil.json",
      filters: [{ name: "Blender Grease Pencil JSON", extensions: ["json"] }],
      data: buildVoxelGreaseJSON()
    });
    setStatus(res.ok ? "Grease Pencil JSON exported." : "Save cancelled.");
  }
  // Blender pack
  function blenderImporterScript() {
    return "bl_info = {\n    \"name\": \"Pixel Bug Blender Bridge\",\n    \"author\": \"Pixel Bug\",\n    \"version\": (1, 3, 29),\n    \"blender\": (3, 6, 0),\n    \"location\": \"View3D > Sidebar > PixelBug\",\n    \"description\": \"Imports and updates Pixel Bug voxel models with exact armatures.\",\n    \"category\": \"Import-Export\",\n}\n\nimport json\nimport math\nimport os\nimport struct\nimport bpy\nfrom bpy_extras.io_utils import ImportHelper\nfrom bpy.props import BoolProperty, EnumProperty, FloatProperty, StringProperty\n\n\n# File limits\nMAX_JSON_BYTES = 64 * 1024 * 1024\nMAX_GLB_BYTES = 512 * 1024 * 1024\nMAX_GLB_JSON_BYTES = 16 * 1024 * 1024\nMAX_CUBES = 3200000\nMAX_STROKES = 500000\nMAX_POINTS = 2000000\nMAX_FRAMES = 240\n\n\n# Path tools\ndef safe_pack_target(base_directory, target):\n    value = str(target or \"\")\n    if not value or len(value) > 240 or os.path.isabs(value):\n        raise ValueError(\"Pack file entry is not valid.\")\n    root = os.path.realpath(base_directory)\n    resolved = os.path.realpath(os.path.join(root, value))\n    try:\n        inside = os.path.commonpath([root, resolved]) == root\n    except ValueError:\n        inside = False\n    if not inside or os.path.splitext(resolved)[1].lower() != \".json\":\n        raise ValueError(\"Pack file entry leaves the selected folder.\")\n    return resolved\n\n\ndef load_json_file(filepath, allowed_root=None):\n    resolved = os.path.realpath(filepath)\n    if allowed_root:\n        root = os.path.realpath(allowed_root)\n        try:\n            inside = os.path.commonpath([root, resolved]) == root\n        except ValueError:\n            inside = False\n        if not inside:\n            raise ValueError(\"JSON file leaves the selected folder.\")\n    if os.path.splitext(resolved)[1].lower() != \".json\":\n        raise ValueError(\"Only JSON files can be imported here.\")\n    size = os.path.getsize(resolved)\n    if size < 1 or size > MAX_JSON_BYTES:\n        raise ValueError(\"JSON file size is not supported.\")\n    with open(resolved, \"r\", encoding=\"utf-8\") as handle:\n        data = json.load(handle)\n    if not isinstance(data, dict):\n        raise ValueError(\"JSON root must be an object.\")\n    return data\n\n\n# Data checks\ndef finite_number(value):\n    if isinstance(value, bool):\n        return False\n    try:\n        return math.isfinite(float(value))\n    except (TypeError, ValueError):\n        return False\n\n\ndef valid_vector(value, minimum=-1000000.0, maximum=1000000.0):\n    return isinstance(value, (list, tuple)) and len(value) >= 3 and all(finite_number(item) and minimum <= float(item) <= maximum for item in value[:3])\n\n\ndef validate_cube(cube):\n    if not isinstance(cube, dict):\n        raise ValueError(\"Voxel cube data is not valid.\")\n    if not valid_vector(cube.get(\"position\", [])):\n        raise ValueError(\"Voxel cube position is not valid.\")\n    if not valid_vector(cube.get(\"scale\", []), 0.000001, 1000000.0):\n        raise ValueError(\"Voxel cube scale is not valid.\")\n    color = cube.get(\"color\", \"#ffffff\")\n    if not isinstance(color, str) or len(color) > 64:\n        raise ValueError(\"Voxel cube color is not valid.\")\n\n\ndef validate_stroke(stroke):\n    if not isinstance(stroke, dict) or not isinstance(stroke.get(\"points\", []), list):\n        raise ValueError(\"Stroke data is not valid.\")\n    color = stroke.get(\"color\", \"#ffffff\")\n    if not isinstance(color, str) or len(color) > 64:\n        raise ValueError(\"Stroke color is not valid.\")\n    for point in stroke.get(\"points\", []):\n        if not valid_vector(point):\n            raise ValueError(\"Stroke point data is not valid.\")\n\n\ndef validate_import_data(data):\n    cubes = data.get(\"cubes\", [])\n    strokes = data.get(\"strokes\", [])\n    frames = data.get(\"frames\", [])\n    if not isinstance(cubes, list) or len(cubes) > MAX_CUBES:\n        raise ValueError(\"Voxel cube count is not supported.\")\n    if not isinstance(strokes, list) or len(strokes) > MAX_STROKES:\n        raise ValueError(\"Stroke count is not supported.\")\n    if not isinstance(frames, list) or len(frames) > MAX_FRAMES:\n        raise ValueError(\"Animation frame count is not supported.\")\n    for cube in cubes:\n        validate_cube(cube)\n    point_count = 0\n    for stroke in strokes:\n        validate_stroke(stroke)\n        point_count += len(stroke.get(\"points\", []))\n        if point_count > MAX_POINTS:\n            raise ValueError(\"Stroke point count is not supported.\")\n    frame_cubes = 0\n    frame_points = 0\n    for frame in frames:\n        if not isinstance(frame, dict):\n            raise ValueError(\"Animation frame data is not valid.\")\n        item_cubes = frame.get(\"cubes\", [])\n        item_strokes = frame.get(\"strokes\", [])\n        if not isinstance(item_cubes, list) or not isinstance(item_strokes, list):\n            raise ValueError(\"Animation frame data is not valid.\")\n        frame_cubes += len(item_cubes)\n        if frame_cubes > MAX_CUBES:\n            raise ValueError(\"Animation cube count is not supported.\")\n        for cube in item_cubes:\n            validate_cube(cube)\n        for stroke in item_strokes:\n            validate_stroke(stroke)\n            frame_points += len(stroke.get(\"points\", []))\n            if frame_points > MAX_POINTS:\n                raise ValueError(\"Animation point count is not supported.\")\n    return data\n\n\n# Color tools\ndef hex_to_rgba(value):\n    clean = str(value or \"#ffffff\").strip().lstrip(\"#\")\n    if len(clean) != 6:\n        return (1.0, 1.0, 1.0, 1.0)\n    try:\n        return tuple(int(clean[index:index + 2], 16) / 255 for index in (0, 2, 4)) + (1.0,)\n    except ValueError:\n        return (1.0, 1.0, 1.0, 1.0)\n\n\n# Material tools\ndef material_for_color(hex_color, emission=False):\n    name = f\"PB_{str(hex_color).strip().lstrip('#').upper()}\"\n    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)\n    material.diffuse_color = hex_to_rgba(hex_color)\n    material.use_nodes = True\n    nodes = material.node_tree.nodes\n    shader = nodes.get(\"Principled BSDF\")\n    if shader:\n        rgba = hex_to_rgba(hex_color)\n        shader.inputs[\"Base Color\"].default_value = rgba\n        if \"Emission Color\" in shader.inputs:\n            shader.inputs[\"Emission Color\"].default_value = rgba if emission else (0.0, 0.0, 0.0, 1.0)\n        if \"Emission Strength\" in shader.inputs:\n            shader.inputs[\"Emission Strength\"].default_value = 0.35 if emission else 0.0\n    return material\n\n\n# Mesh tools\ndef create_cube_mesh(name, cubes, bevel=0.0, emission=False):\n    vertices = []\n    faces = []\n    material_slots = []\n    for cube in cubes:\n        center_x, center_y, center_z = cube.get(\"position\", [0, 0, 0])\n        size_x, size_y, size_z = cube.get(\"scale\", [1, 1, 1])\n        x0, x1 = center_x - size_x / 2, center_x + size_x / 2\n        y0, y1 = center_y - size_y / 2, center_y + size_y / 2\n        z0, z1 = center_z - size_z / 2, center_z + size_z / 2\n        start = len(vertices)\n        vertices.extend([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)])\n        faces.extend([(start, start + 1, start + 2, start + 3), (start + 4, start + 7, start + 6, start + 5), (start, start + 4, start + 5, start + 1), (start + 1, start + 5, start + 6, start + 2), (start + 2, start + 6, start + 7, start + 3), (start + 3, start + 7, start + 4, start)])\n        material_slots.extend([cube.get(\"color\", \"#ffffff\")] * 6)\n    mesh = bpy.data.meshes.new(name)\n    mesh.from_pydata(vertices, [], faces)\n    mesh.update()\n    obj = bpy.data.objects.new(name, mesh)\n    bpy.context.collection.objects.link(obj)\n    colors = []\n    for color in material_slots:\n        if color not in colors:\n            colors.append(color)\n            obj.data.materials.append(material_for_color(color, emission))\n    index_map = {color: index for index, color in enumerate(colors)}\n    for polygon, color in zip(obj.data.polygons, material_slots):\n        polygon.material_index = index_map[color]\n    if bevel > 0:\n        modifier = obj.modifiers.new(\"Pixel Bug Bevel\", \"BEVEL\")\n        modifier.width = bevel\n        modifier.segments = 2\n        obj.modifiers.new(\"Pixel Bug Weighted Normals\", \"WEIGHTED_NORMAL\")\n    return obj\n\n\n# Point tools\ndef create_point_carrier(name, cubes):\n    mesh = bpy.data.meshes.new(name)\n    vertices = [tuple(cube.get(\"position\", [0, 0, 0])) for cube in cubes]\n    mesh.from_pydata(vertices, [], [])\n    mesh.update()\n    obj = bpy.data.objects.new(name, mesh)\n    bpy.context.collection.objects.link(obj)\n    obj[\"pixelbug_hint\"] = \"Use these vertices as Geometry Nodes points. Scale, color, and depth arrays are stored as custom properties.\"\n    obj[\"pb_scales\"] = [value for cube in cubes for value in cube.get(\"scale\", [1, 1, 1])]\n    obj[\"pb_colors\"] = [cube.get(\"color\", \"#ffffff\") for cube in cubes]\n    obj[\"pb_depths\"] = [cube.get(\"depth\", 1) for cube in cubes]\n    try:\n        obj.modifiers.new(\"Pixel Bug Geometry Nodes\", \"NODES\")\n    except Exception:\n        pass\n    return obj\n\n\n# Stroke tools\ndef create_curve_strokes(name, strokes, emission=False, parent=None):\n    collection = bpy.data.collections.new(name)\n    if parent:\n        parent.children.link(collection)\n    else:\n        bpy.context.scene.collection.children.link(collection)\n    for index, stroke in enumerate(strokes, start=1):\n        curve = bpy.data.curves.new(f\"PB_Stroke_{stroke.get('id', index)}\", \"CURVE\")\n        curve.dimensions = \"3D\"\n        curve.resolution_u = 1\n        curve.fill_mode = \"FULL\"\n        curve.bevel_depth = 0.015\n        spline = curve.splines.new(\"POLY\")\n        points = stroke.get(\"points\", [])\n        spline.points.add(max(0, len(points) - 1))\n        for point, coordinate in zip(spline.points, points):\n            point.co = (coordinate[0], coordinate[1], coordinate[2], 1.0)\n        obj = bpy.data.objects.new(curve.name, curve)\n        obj.data.materials.append(material_for_color(stroke.get(\"color\", \"#ffffff\"), emission))\n        collection.objects.link(obj)\n    return collection\n\n\n# Grease tools\ndef create_grease_reference(name, strokes, emission=False, frames=None):\n    if frames:\n        root = bpy.data.collections.new(name)\n        bpy.context.scene.collection.children.link(root)\n        for item in frames:\n            frame_collection = create_curve_strokes(f\"{name}_Frame_{item.get('index', 0) + 1}\", item.get(\"strokes\", []), emission, root)\n            hidden = item.get(\"index\", 0) != 0\n            frame_collection.hide_viewport = hidden\n            frame_collection.hide_render = hidden\n        return root\n    return create_curve_strokes(name, strokes, emission)\n\n\n# GLB tools\ndef read_glb_json(filepath):\n    file_size = os.path.getsize(filepath)\n    if file_size < 20 or file_size > MAX_GLB_BYTES:\n        raise ValueError(\"The GLB file size is not supported.\")\n    with open(filepath, \"rb\") as handle:\n        header = handle.read(12)\n        if len(header) != 12:\n            raise ValueError(\"The GLB header is incomplete.\")\n        magic, version, length = struct.unpack(\"<III\", header)\n        if magic != 0x46546C67 or version != 2:\n            raise ValueError(\"The file is not a glTF 2.0 binary.\")\n        if length != file_size:\n            raise ValueError(\"The GLB length does not match the file size.\")\n        while handle.tell() < length:\n            remaining = length - handle.tell()\n            if remaining < 8:\n                raise ValueError(\"The GLB chunk header is incomplete.\")\n            chunk_header = handle.read(8)\n            chunk_length, chunk_type = struct.unpack(\"<II\", chunk_header)\n            if chunk_length > length - handle.tell():\n                raise ValueError(\"The GLB chunk length is invalid.\")\n            if chunk_type == 0x4E4F534A and chunk_length > MAX_GLB_JSON_BYTES:\n                raise ValueError(\"The GLB JSON chunk is too large.\")\n            payload = handle.read(chunk_length)\n            if len(payload) != chunk_length:\n                raise ValueError(\"The GLB chunk is incomplete.\")\n            if chunk_type == 0x4E4F534A:\n                data = json.loads(payload.decode(\"utf-8\").rstrip(\" \\t\\r\\n\\0\"))\n                if not isinstance(data, dict):\n                    raise ValueError(\"The GLB JSON root is not an object.\")\n                return data\n    raise ValueError(\"The GLB does not contain a JSON chunk.\")\n\n\ndef pixelbug_manifest(filepath):\n    data = read_glb_json(filepath)\n    manifest = data.get(\"extras\", {}).get(\"pixelBug\")\n    if isinstance(manifest, dict) and manifest.get(\"format\") == \"pixelbug-armature\":\n        return manifest\n    return None\n\n\ndef normalized_path(filepath):\n    return os.path.normcase(os.path.abspath(bpy.path.abspath(filepath or \"\"))) if filepath else \"\"\n\n\ndef imported_objects(before):\n    return [obj for obj in bpy.data.objects if obj.as_pointer() not in before]\n\n\ndef import_glb(filepath):\n    before = {obj.as_pointer() for obj in bpy.data.objects}\n    result = bpy.ops.import_scene.gltf(\n        filepath=filepath,\n        disable_bone_shape=True,\n        bone_heuristic=\"FORTUNE\",\n        guess_original_bind_pose=False,\n        import_scene_extras=True,\n    )\n    if \"FINISHED\" not in result:\n        raise RuntimeError(\"Blender could not import the GLB file.\")\n    return imported_objects(before)\n\n\n# Armature tools\ndef vector_close(first, second, tolerance=0.0001):\n    return all(abs(float(first[index]) - float(second[index])) <= tolerance for index in range(3))\n\n\ndef set_object_mode():\n    active = bpy.context.view_layer.objects.active\n    if active and active.mode != \"OBJECT\":\n        bpy.ops.object.mode_set(mode=\"OBJECT\")\n\n\ndef apply_exact_armature(armature, manifest):\n    bones = manifest.get(\"bones\", []) if manifest else []\n    if not armature or not bones:\n        return {}\n    existing_names = {}\n    for data_bone in armature.data.bones:\n        bone_id = str(data_bone.get(\"pixelbug_bone_id\", \"\"))\n        if bone_id:\n            existing_names[bone_id] = data_bone.name\n    set_object_mode()\n    bpy.ops.object.select_all(action=\"DESELECT\")\n    armature.select_set(True)\n    bpy.context.view_layer.objects.active = armature\n    bpy.ops.object.mode_set(mode=\"EDIT\")\n    edit_bones = armature.data.edit_bones\n    created = {}\n    rename_map = {}\n    retained = set()\n    for item in bones:\n        bone_id = str(item.get(\"id\", \"\"))\n        name = str(item.get(\"name\") or item.get(\"sourceName\") or \"Bone\")[:63]\n        previous_name = existing_names.get(bone_id, name)\n        bone = edit_bones.get(previous_name) or edit_bones.get(name) or edit_bones.new(name)\n        old_name = bone.name\n        bone.name = name\n        if old_name != bone.name:\n            rename_map[old_name] = bone.name\n        retained.add(bone.name)\n        bone.parent = None\n        bone.use_connect = False\n        head = item.get(\"headBlender\", [0, 0, 0])\n        tail = item.get(\"tailBlender\", [0, 0, 1])\n        bone.head = tuple(float(value) for value in head[:3])\n        bone.tail = tuple(float(value) for value in tail[:3])\n        if (bone.tail - bone.head).length < 0.0001:\n            bone.tail.z += 0.1\n        bone.roll = math.radians(float(item.get(\"rollDegrees\", 0.0)))\n        bone.use_deform = bool(item.get(\"deform\", True))\n        created[bone_id or bone.name] = bone\n    for edit_bone in list(edit_bones):\n        if edit_bone.name not in retained:\n            edit_bones.remove(edit_bone)\n    for item in bones:\n        bone = created.get(str(item.get(\"id\", \"\")))\n        parent = created.get(str(item.get(\"parentBoneId\", \"\")))\n        if not bone:\n            continue\n        if parent:\n            bone.parent = parent\n            connected = bool(item.get(\"connected\", False)) and vector_close(bone.head, parent.tail)\n            bone.use_connect = connected\n            if connected:\n                bone.head = parent.tail\n        bone.roll = math.radians(float(item.get(\"rollDegrees\", 0.0)))\n    bpy.ops.object.mode_set(mode=\"OBJECT\")\n    for item in bones:\n        data_bone = armature.data.bones.get(str(item.get(\"name\") or item.get(\"sourceName\") or \"Bone\")[:63])\n        if data_bone:\n            data_bone[\"pixelbug_bone_id\"] = str(item.get(\"id\", \"\"))\n            data_bone[\"pixelbug_part_id\"] = str(item.get(\"partId\", \"\"))\n            data_bone.use_deform = bool(item.get(\"deform\", True))\n    armature.data.display_type = \"OCTAHEDRAL\"\n    armature.show_in_front = True\n    armature.name = str(manifest.get(\"name\") or \"Voxel Armature\")\n    armature.data.name = armature.name\n    return rename_map\n\n\ndef find_armature(objects):\n    return next((obj for obj in objects if obj.type == \"ARMATURE\"), None)\n\n\ndef find_meshes(objects):\n    return [obj for obj in objects if obj.type == \"MESH\"]\n\n\ndef ensure_armature_modifier(mesh, armature):\n    if not mesh or not armature:\n        return None\n    modifier = next((item for item in mesh.modifiers if item.type == \"ARMATURE\"), None)\n    if not modifier:\n        modifier = mesh.modifiers.new(\"Voxel Armature\", \"ARMATURE\")\n    modifier.object = armature\n    return modifier\n\n\ndef rename_vertex_groups(meshes, rename_map):\n    if not rename_map:\n        return\n    for mesh in meshes:\n        for old_name, new_name in rename_map.items():\n            group = mesh.vertex_groups.get(old_name)\n            if group and not mesh.vertex_groups.get(new_name):\n                group.name = new_name\n\n\ndef tag_source(objects, filepath, manifest):\n    source_path = normalized_path(filepath)\n    source_id = str((manifest or {}).get(\"sourceId\") or source_path)\n    geometry = str((manifest or {}).get(\"geometry\") or \"\")\n    animation = (manifest or {}).get(\"animation\") if isinstance((manifest or {}).get(\"animation\"), dict) else None\n    for obj in objects:\n        obj[\"pixelbug_source_path\"] = source_path\n        obj[\"pixelbug_source_id\"] = source_id\n        obj[\"pixelbug_geometry\"] = geometry\n        obj[\"pixelbug_role\"] = \"armature\" if obj.type == \"ARMATURE\" else \"mesh\" if obj.type == \"MESH\" else \"object\"\n        if obj.type == \"ARMATURE\" and animation:\n            obj[\"pixelbug_animation_name\"] = str(animation.get(\"name\") or \"Voxel Armature Animation\")\n            obj[\"pixelbug_animation_frames\"] = int(animation.get(\"frameCount\") or 0)\n            obj[\"pixelbug_animation_loop\"] = str(animation.get(\"loopMode\") or \"loop\")\n    bpy.context.scene.pixelbug_source_path = source_path\n    return source_id\n\n\ndef finish_glb_import(filepath, imported, manifest):\n    armature = find_armature(imported)\n    meshes = find_meshes(imported)\n    rename_map = apply_exact_armature(armature, manifest) if armature else {}\n    rename_vertex_groups(meshes, rename_map)\n    for mesh in meshes:\n        ensure_armature_modifier(mesh, armature)\n    tag_source(imported, filepath, manifest)\n    bpy.ops.object.select_all(action=\"DESELECT\")\n    for obj in meshes:\n        obj.select_set(True)\n    if armature:\n        armature.select_set(True)\n        bpy.context.view_layer.objects.active = armature\n    elif meshes:\n        bpy.context.view_layer.objects.active = meshes[0]\n    return armature, meshes\n\n\n# Source tools\ndef source_path(context):\n    scene_path = normalized_path(getattr(context.scene, \"pixelbug_source_path\", \"\"))\n    if scene_path:\n        return scene_path\n    active = context.active_object\n    return normalized_path(active.get(\"pixelbug_source_path\", \"\")) if active else \"\"\n\n\ndef source_objects(filepath, source_id=\"\"):\n    path = normalized_path(filepath)\n    matches = []\n    for obj in bpy.data.objects:\n        object_path = normalized_path(obj.get(\"pixelbug_source_path\", \"\"))\n        object_id = str(obj.get(\"pixelbug_source_id\", \"\"))\n        if source_id and object_id == source_id:\n            matches.append(obj)\n        elif path and object_path == path:\n            matches.append(obj)\n    return matches\n\n\ndef remove_objects(objects):\n    for obj in list(objects):\n        if obj and obj.name in bpy.data.objects:\n            bpy.data.objects.remove(obj, do_unlink=True)\n\n\ndef copy_vertex_groups(source, target):\n    for group in list(target.vertex_groups):\n        target.vertex_groups.remove(group)\n    target_groups = [target.vertex_groups.new(name=group.name) for group in source.vertex_groups]\n    for vertex in source.data.vertices:\n        for membership in vertex.groups:\n            if membership.group < len(target_groups):\n                target_groups[membership.group].add([vertex.index], membership.weight, \"REPLACE\")\n\n\ndef replace_mesh_data(source, target, armature):\n    previous_data = target.data\n    target.data = source.data\n    copy_vertex_groups(source, target)\n    ensure_armature_modifier(target, armature)\n    if previous_data and previous_data.users == 0:\n        bpy.data.meshes.remove(previous_data)\n\n\ndef load_update_source(context):\n    filepath = source_path(context)\n    if not filepath or not os.path.isfile(filepath):\n        raise FileNotFoundError(\"Choose an exported Pixel Bug GLB first.\")\n    manifest = pixelbug_manifest(filepath)\n    if not manifest:\n        raise ValueError(\"The source GLB does not contain Pixel Bug armature metadata.\")\n    source_id = str(manifest.get(\"sourceId\") or \"\")\n    existing = source_objects(filepath, source_id)\n    return filepath, manifest, existing\n\n\ndef import_temporary(filepath, manifest):\n    imported = import_glb(filepath)\n    armature, meshes = finish_glb_import(filepath, imported, manifest)\n    return imported, armature, meshes\n\n\n# Bridge operators\nclass PIXELBUG_OT_import_glb(bpy.types.Operator, ImportHelper):\n    bl_idname = \"import_scene.pixelbug_glb\"\n    bl_label = \"Import Pixel Bug GLB\"\n    bl_options = {\"REGISTER\", \"UNDO\"}\n\n    filename_ext = \".glb\"\n    filter_glob: StringProperty(default=\"*.glb\", options={\"HIDDEN\"})\n\n    def execute(self, context):\n        imported = []\n        try:\n            manifest = pixelbug_manifest(self.filepath)\n            imported = import_glb(self.filepath)\n            armature, meshes = finish_glb_import(self.filepath, imported, manifest)\n        except Exception as error:\n            remove_objects(imported)\n            self.report({\"ERROR\"}, str(error))\n            return {\"CANCELLED\"}\n        if not armature or not meshes:\n            self.report({\"WARNING\"}, \"The file imported, but a mesh or armature was not found.\")\n        elif manifest:\n            animation = manifest.get(\"animation\") if isinstance(manifest.get(\"animation\"), dict) else None\n            animation_text = f\" with {int(animation.get('frameCount') or 0)} captured pose frames\" if animation else \"\"\n            self.report({\"INFO\"}, f\"Imported {len(meshes)} voxel mesh, rebuilt {len(manifest.get('bones', []))} exact bones{animation_text}.\")\n        else:\n            self.report({\"WARNING\"}, \"Imported with standard glTF armature handling because exact metadata was not found.\")\n        return {\"FINISHED\"}\n\n\nclass PIXELBUG_OT_reimport_geometry(bpy.types.Operator):\n    bl_idname = \"pixelbug.reimport_geometry\"\n    bl_label = \"Reimport Geometry\"\n    bl_options = {\"REGISTER\", \"UNDO\"}\n\n    def execute(self, context):\n        imported = []\n        try:\n            filepath, manifest, existing = load_update_source(context)\n            old_armature = find_armature(existing)\n            old_meshes = find_meshes(existing)\n            imported, new_armature, new_meshes = import_temporary(filepath, manifest)\n            if not new_meshes:\n                raise ValueError(\"The updated GLB has no voxel mesh.\")\n            if old_meshes:\n                for index, old_mesh in enumerate(old_meshes):\n                    source = new_meshes[min(index, len(new_meshes) - 1)]\n                    replace_mesh_data(source, old_mesh, old_armature or new_armature)\n                    tag_source([old_mesh], filepath, manifest)\n                remove_objects(imported)\n            else:\n                for mesh in new_meshes:\n                    ensure_armature_modifier(mesh, old_armature or new_armature)\n                if old_armature and new_armature:\n                    remove_objects([new_armature])\n            if old_armature:\n                tag_source([old_armature], filepath, manifest)\n            self.report({\"INFO\"}, \"Voxel geometry, materials, and skin weights were updated.\")\n            return {\"FINISHED\"}\n        except Exception as error:\n            remove_objects(imported)\n            self.report({\"ERROR\"}, str(error))\n            return {\"CANCELLED\"}\n\n\nclass PIXELBUG_OT_update_materials(bpy.types.Operator):\n    bl_idname = \"pixelbug.update_materials\"\n    bl_label = \"Update Materials\"\n    bl_options = {\"REGISTER\", \"UNDO\"}\n\n    def execute(self, context):\n        imported = []\n        try:\n            filepath, manifest, existing = load_update_source(context)\n            old_meshes = find_meshes(existing)\n            imported, _armature, new_meshes = import_temporary(filepath, manifest)\n            if not old_meshes or not new_meshes:\n                raise ValueError(\"A current and updated voxel mesh are required.\")\n            for index, old_mesh in enumerate(old_meshes):\n                source = new_meshes[min(index, len(new_meshes) - 1)]\n                old_mesh.data.materials.clear()\n                for material in source.data.materials:\n                    old_mesh.data.materials.append(material)\n            remove_objects(imported)\n            self.report({\"INFO\"}, \"Voxel material slots were updated.\")\n            return {\"FINISHED\"}\n        except Exception as error:\n            remove_objects(imported)\n            self.report({\"ERROR\"}, str(error))\n            return {\"CANCELLED\"}\n\n\nclass PIXELBUG_OT_update_armature(bpy.types.Operator):\n    bl_idname = \"pixelbug.update_armature\"\n    bl_label = \"Update Armature\"\n    bl_options = {\"REGISTER\", \"UNDO\"}\n\n    def execute(self, context):\n        try:\n            filepath, manifest, existing = load_update_source(context)\n            armature = find_armature(existing)\n            if not armature:\n                raise ValueError(\"No linked Pixel Bug armature was found.\")\n            rename_map = apply_exact_armature(armature, manifest)\n            rename_vertex_groups(find_meshes(existing), rename_map)\n            tag_source([armature], filepath, manifest)\n            self.report({\"INFO\"}, f\"Rebuilt {len(manifest.get('bones', []))} exact bones.\")\n            return {\"FINISHED\"}\n        except Exception as error:\n            self.report({\"ERROR\"}, str(error))\n            return {\"CANCELLED\"}\n\n\nclass PIXELBUG_OT_rebind_mesh(bpy.types.Operator):\n    bl_idname = \"pixelbug.rebind_mesh\"\n    bl_label = \"Rebind Mesh\"\n    bl_options = {\"REGISTER\", \"UNDO\"}\n\n    def execute(self, context):\n        imported = []\n        try:\n            filepath, manifest, existing = load_update_source(context)\n            old_meshes = find_meshes(existing)\n            imported, _armature, new_meshes = import_temporary(filepath, manifest)\n            if not old_meshes or not new_meshes:\n                raise ValueError(\"A current and updated voxel mesh are required.\")\n            for index, old_mesh in enumerate(old_meshes):\n                source = new_meshes[min(index, len(new_meshes) - 1)]\n                if len(source.data.vertices) != len(old_mesh.data.vertices):\n                    raise ValueError(\"The vertex count changed. Use Reimport Geometry instead.\")\n                copy_vertex_groups(source, old_mesh)\n            remove_objects(imported)\n            self.report({\"INFO\"}, \"Bone skin weights were refreshed.\")\n            return {\"FINISHED\"}\n        except Exception as error:\n            remove_objects(imported)\n            self.report({\"ERROR\"}, str(error))\n            return {\"CANCELLED\"}\n\n\nclass PIXELBUG_OT_validate_model(bpy.types.Operator):\n    bl_idname = \"pixelbug.validate_model\"\n    bl_label = \"Validate Model\"\n\n    def execute(self, context):\n        try:\n            filepath, manifest, existing = load_update_source(context)\n            armature = find_armature(existing)\n            meshes = find_meshes(existing)\n            issues = []\n            expected = {str(item.get(\"name\", \"\")) for item in manifest.get(\"bones\", []) if item.get(\"deform\", True)}\n            if not armature:\n                issues.append(\"armature missing\")\n            if not meshes:\n                issues.append(\"mesh missing\")\n            if armature:\n                actual = {bone.name for bone in armature.data.bones if bone.use_deform}\n                missing = expected - actual\n                if missing:\n                    issues.append(f\"{len(missing)} deform bones missing\")\n            for mesh in meshes:\n                if not any(modifier.type == \"ARMATURE\" and modifier.object == armature for modifier in mesh.modifiers):\n                    issues.append(f\"{mesh.name} has no linked Armature modifier\")\n                groups = {group.name for group in mesh.vertex_groups}\n                missing_groups = expected - groups\n                if missing_groups:\n                    issues.append(f\"{mesh.name} is missing {len(missing_groups)} vertex groups\")\n            if issues:\n                self.report({\"WARNING\"}, \"; \".join(issues))\n            else:\n                self.report({\"INFO\"}, f\"Model is linked and valid: {len(meshes)} mesh, {len(expected)} deform bones, source {os.path.basename(filepath)}.\")\n            return {\"FINISHED\"}\n        except Exception as error:\n            self.report({\"ERROR\"}, str(error))\n            return {\"CANCELLED\"}\n\n\nclass PIXELBUG_OT_open_source_folder(bpy.types.Operator):\n    bl_idname = \"pixelbug.open_source_folder\"\n    bl_label = \"Open Source Folder\"\n\n    def execute(self, context):\n        filepath = source_path(context)\n        if not filepath:\n            self.report({\"ERROR\"}, \"Choose an exported Pixel Bug GLB first.\")\n            return {\"CANCELLED\"}\n        bpy.ops.wm.path_open(filepath=os.path.dirname(filepath))\n        return {\"FINISHED\"}\n\n\n# Import operator\nclass PIXELBUG_OT_import_json(bpy.types.Operator, ImportHelper):\n    bl_idname = \"import_scene.pixelbug_json\"\n    bl_label = \"Import Pixel Bug JSON\"\n    bl_options = {\"REGISTER\", \"UNDO\"}\n\n    filename_ext = \".json\"\n    filter_glob: StringProperty(default=\"*.json\", options={\"HIDDEN\"})\n    import_mode: EnumProperty(\n        name=\"Import Mode\",\n        items=(\n            (\"AUTO\", \"Auto\", \"Choose from the Pixel Bug file type\"),\n            (\"MESH\", \"Voxel Mesh\", \"Create editable colored cube geometry\"),\n            (\"POINTS\", \"Geometry Nodes Points\", \"Create a point carrier for Geometry Nodes\"),\n            (\"BOTH\", \"Mesh + Points\", \"Create editable mesh plus point carrier\"),\n            (\"GREASE\", \"Grease Pencil Reference\", \"Create Grease Pencil-friendly curve strokes\"),\n            (\"ANIMATION\", \"Animation Frames\", \"Create frame collections for Pixel Bug animation data\"),\n        ),\n        default=\"AUTO\",\n    )\n    bevel_width: FloatProperty(name=\"Bevel Width\", default=0.0, min=0.0, max=0.5)\n    use_emission: BoolProperty(name=\"Use Emission Materials\", default=False)\n\n    def execute(self, context):\n        try:\n            data = load_json_file(self.filepath)\n            kind = data.get(\"type\", \"\")\n            if kind == \"pixelbug-blender-pack\":\n                files = data.get(\"files\", {})\n                if not isinstance(files, dict):\n                    raise ValueError(\"Pack for Blender file entries are not valid.\")\n                target = files.get(\"greasePencil\") if self.import_mode == \"GREASE\" else files.get(\"nodes\")\n                if not target:\n                    raise ValueError(\"Pack for Blender is missing the requested file entry.\")\n                base_directory = os.path.dirname(os.path.realpath(self.filepath))\n                target_path = safe_pack_target(base_directory, target)\n                data = load_json_file(target_path, base_directory)\n                kind = data.get(\"type\", \"\")\n            validate_import_data(data)\n        except (OSError, ValueError, json.JSONDecodeError) as error:\n            self.report({\"ERROR\"}, str(error))\n            return {\"CANCELLED\"}\n        cubes = data.get(\"cubes\", [])\n        strokes = data.get(\"strokes\", [])\n        if kind == \"pixelbug-geometry-nodes\":\n            mode = self.import_mode\n            frames = data.get(\"frames\", [])\n            if mode == \"ANIMATION\" and frames:\n                root = bpy.data.collections.new(\"PixelBug_Animation_Frames\")\n                bpy.context.scene.collection.children.link(root)\n                for item in frames:\n                    obj = create_cube_mesh(f\"PixelBug_Frame_{item.get('index', 0) + 1}\", item.get(\"cubes\", []), self.bevel_width, self.use_emission)\n                    for collection in obj.users_collection:\n                        collection.objects.unlink(obj)\n                    root.objects.link(obj)\n                    hidden = item.get(\"index\", 0) != data.get(\"activeFrame\", 0)\n                    obj.hide_viewport = hidden\n                    obj.hide_render = hidden\n                return {\"FINISHED\"}\n            if mode in {\"AUTO\", \"BOTH\"}:\n                create_cube_mesh(\"PixelBug_Voxel_Mesh\", cubes, self.bevel_width, self.use_emission)\n                create_point_carrier(\"PixelBug_Geometry_Nodes_Points\", cubes)\n            elif mode == \"MESH\":\n                create_cube_mesh(\"PixelBug_Voxel_Mesh\", cubes, self.bevel_width, self.use_emission)\n            elif mode == \"POINTS\":\n                create_point_carrier(\"PixelBug_Geometry_Nodes_Points\", cubes)\n            else:\n                self.report({\"ERROR\"}, \"Selected mode is not valid for Geometry Nodes JSON.\")\n                return {\"CANCELLED\"}\n            return {\"FINISHED\"}\n        if kind == \"pixelbug-grease-pencil\":\n            create_grease_reference(\"PixelBug_Grease_Pencil_Reference\", strokes, self.use_emission, data.get(\"frames\") if self.import_mode == \"ANIMATION\" else None)\n            return {\"FINISHED\"}\n        self.report({\"ERROR\"}, \"Unsupported Pixel Bug JSON type.\")\n        return {\"CANCELLED\"}\n\n\n# Sidebar panel\nclass PIXELBUG_PT_bridge(bpy.types.Panel):\n    bl_label = \"PixelBug\"\n    bl_idname = \"PIXELBUG_PT_bridge\"\n    bl_space_type = \"VIEW_3D\"\n    bl_region_type = \"UI\"\n    bl_category = \"PixelBug\"\n\n    def draw(self, context):\n        layout = self.layout\n        layout.operator(PIXELBUG_OT_import_glb.bl_idname, text=\"Import Model\", icon=\"IMPORT\")\n        layout.prop(context.scene, \"pixelbug_source_path\", text=\"Source\")\n        column = layout.column(align=True)\n        column.operator(PIXELBUG_OT_reimport_geometry.bl_idname, icon=\"FILE_REFRESH\")\n        column.operator(PIXELBUG_OT_update_materials.bl_idname, icon=\"MATERIAL\")\n        column.operator(PIXELBUG_OT_update_armature.bl_idname, icon=\"ARMATURE_DATA\")\n        column.operator(PIXELBUG_OT_rebind_mesh.bl_idname, icon=\"MOD_ARMATURE\")\n        layout.separator()\n        row = layout.row(align=True)\n        row.operator(PIXELBUG_OT_validate_model.bl_idname, icon=\"CHECKMARK\")\n        row.operator(PIXELBUG_OT_open_source_folder.bl_idname, text=\"Open Folder\", icon=\"FILE_FOLDER\")\n\n\n# Menu tools\ndef menu_func_import(self, context):\n    self.layout.operator(PIXELBUG_OT_import_glb.bl_idname, text=\"Pixel Bug GLB (.glb)\")\n    self.layout.operator(PIXELBUG_OT_import_json.bl_idname, text=\"Pixel Bug JSON (.json)\")\n\n\n# Register tools\nCLASSES = (\n    PIXELBUG_OT_import_glb,\n    PIXELBUG_OT_reimport_geometry,\n    PIXELBUG_OT_update_materials,\n    PIXELBUG_OT_update_armature,\n    PIXELBUG_OT_rebind_mesh,\n    PIXELBUG_OT_validate_model,\n    PIXELBUG_OT_open_source_folder,\n    PIXELBUG_OT_import_json,\n    PIXELBUG_PT_bridge,\n)\n\n\ndef register():\n    for cls in CLASSES:\n        bpy.utils.register_class(cls)\n    bpy.types.Scene.pixelbug_source_path = StringProperty(name=\"Pixel Bug Source\", subtype=\"FILE_PATH\")\n    bpy.types.TOPBAR_MT_file_import.append(menu_func_import)\n\n\n# Remove tools\ndef unregister():\n    bpy.types.TOPBAR_MT_file_import.remove(menu_func_import)\n    del bpy.types.Scene.pixelbug_source_path\n    for cls in reversed(CLASSES):\n        bpy.utils.unregister_class(cls)\n\n\nif __name__ == \"__main__\":\n    register()\n";
  }
  function blenderReadmeText() {
    return "# Pixel Bug Blender Bridge\n\nThis folder contains optional Blender integration files for Pixel Bug exports.\n\n## Files\n\n- `pixelbug_blender_importer.py` installs into Blender as an import add-on.\n- Geometry Nodes JSON exports contain voxel point, scale, depth, and palette data.\n- Grease Pencil JSON exports contain stroke-friendly outlines for Blender cleanup or animation.\n- Pack for Blender exports the Nodes JSON, Grease Pencil JSON, metadata, palette, and importer docs together so Blender import setup is easier.\n\n## Install the importer\n\n1. Open Blender.\n2. Go to Edit > Preferences > Add-ons.\n3. Choose Install.\n4. Select `pixelbug_blender_importer.py`.\n5. Enable \"Pixel Bug Blender Bridge\".\n\n## Use it\n\n1. In Pixel Bug, open Voxel Preview.\n2. Export one of these:\n   - Export 3D Model: original OBJ/MTL mesh path.\n   - Export Nodes JSON: point-style voxel data for procedural Blender workflows.\n   - Export Grease Pencil: stroke-friendly JSON for 2D/2.5D Blender work.\n   - Pack for Blender: saves the Nodes JSON, Grease Pencil JSON, metadata, palette, and importer files together.\n3. In Blender, use File > Import > Pixel Bug JSON.\n\n## Notes\n\nPack for Blender is not redundant with the separate exports. The separate buttons are quick single-purpose files; Pack for Blender is the handoff bundle for setting up a full Blender workspace.\n\nThe Geometry Nodes JSON keeps Pixel Bug data as positions, scales, colors, depth values, and frame data. The importer creates a point carrier, can create an editable mesh preview, and can build per-frame collections for animation cleanup.\n\nThe Grease Pencil export currently imports as curve strokes because Blender's Grease Pencil Python API differs between Blender versions. These curves are Grease Pencil-friendly references and can be converted or traced in Blender. Animation mode creates one collection per Pixel Bug frame.\n";
  }
  function buildBlenderPackMetadata() {
    return {
      ...voxelExportMetadata("pixelbug-blender-pack"),
      description: "Blender handoff bundle containing Nodes JSON, Grease Pencil JSON, palette, metadata, and importer docs.",
      packageVersion: "1.0",
      appVersion: "1.5.41",
      files: {
        nodes: "pixel-bug-geometry-nodes.json",
        greasePencil: "pixel-bug-grease-pencil.json",
        palette: "pixel-bug-palette.json",
        importer: "pixelbug_blender_importer.py",
        readme: "README_PIXELBUG_BLENDER.md"
      }
    };
  }
  function buildBlenderPaletteJSON() {
    const colors = Array.from(new Set([...(state.palette || []), ...blenderVoxelCubes().map(cube => cube.color)].filter(isHexColor)));
    return {
      type: "pixelbug-blender-palette",
      appVersion: "1.5.41",
      colors,
      activeColor: isHexColor(color) ? color : colors[0] || "#000000",
      presets: Array.isArray(state.palettePresets) ? state.palettePresets.map(preset => ({
        name: preset.name || "Palette",
        colors: Array.isArray(preset.colors) ? preset.colors.filter(isHexColor) : []
      })) : []
    };
  }
  async function exportBlenderPack() {
    const nodesData = buildVoxelNodesJSON();
    const greaseData = buildVoxelGreaseJSON();
    const packData = buildBlenderPackMetadata();
    const res = await window.pixelBug.saveFile({
      title: "Pack for Blender",
      defaultPath: "pixel-bug-blender-pack.json",
      filters: [{ name: "Pixel Bug Blender Pack", extensions: ["json"] }],
      data: JSON.stringify(packData, null, 2),
      extraFiles: [
        { filename: "pixel-bug-geometry-nodes.json", data: nodesData },
        { filename: "pixel-bug-grease-pencil.json", data: greaseData },
        { filename: "pixel-bug-palette.json", data: JSON.stringify(buildBlenderPaletteJSON(), null, 2) },
        { filename: "pixelbug_blender_importer.py", data: blenderImporterScript() },
        { filename: "README_PIXELBUG_BLENDER.md", data: blenderReadmeText() }
      ]
    });
    setStatus(res.ok ? "Blender pack exported with Nodes JSON, Grease Pencil JSON, palette, and importer." : "Save cancelled.");
  }

  return {
    exportVoxelPNG, canvasFramePixels, exportVoxelTurntableGIF, exportVoxelOBJ, voxelPixelsForFrame,
    exportVoxelNodesJSON, exportVoxelGreaseJSON, exportBlenderPack
  };
})();
