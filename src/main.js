import './styles.css';
import * as THREE from 'three';

const host = document.querySelector('#canvas-target');
const markerLayer = document.querySelector('#marker-labels');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
camera.position.set(0, 0, 11);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
host.appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight('#d9f9df', 1.8));
const keyLight = new THREE.DirectionalLight('#fff8c7', 3.2);
keyLight.position.set(4, 5, 7);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight('#79d89a', 1.8);
rimLight.position.set(-5, -2, 4);
scene.add(rimLight);

const globeGroup = new THREE.Group();
globeGroup.rotation.set(-0.12, -1.57, -0.08);
scene.add(globeGroup);

const continentOutlines = [
  [[-168, 65], [-154, 72], [-140, 70], [-130, 55], [-124, 49], [-123, 40], [-117, 32], [-108, 27], [-98, 19], [-90, 18], [-83, 25], [-80, 32], [-76, 35], [-70, 45], [-60, 49], [-58, 56], [-66, 60], [-75, 59], [-83, 67], [-96, 72], [-111, 72], [-124, 69], [-140, 70], [-154, 67]],
  [[-52, 60], [-44, 60], [-39, 67], [-43, 76], [-50, 82], [-58, 79], [-61, 72]],
  [[-81, 12], [-73, 10], [-66, 8], [-60, 4], [-51, 2], [-46, -5], [-50, -15], [-54, -24], [-60, -35], [-68, -55], [-74, -51], [-76, -39], [-80, -20], [-78, -4]],
  [[-17, 36], [-7, 37], [8, 36], [19, 32], [33, 30], [43, 12], [50, 10], [44, -12], [38, -20], [34, -34], [18, -35], [10, -29], [2, -17], [-5, -5], [-14, 8], [-17, 20]],
  [[-10, 36], [-10, 44], [-6, 50], [-10, 56], [-5, 59], [2, 55], [8, 58], [14, 55], [22, 58], [28, 55], [34, 48], [29, 42], [36, 36], [40, 35], [47, 40], [55, 48], [68, 55], [80, 60], [93, 58], [105, 61], [120, 54], [132, 49], [143, 50], [153, 59], [166, 61], [179, 54], [171, 45], [155, 42], [145, 38], [136, 35], [129, 31], [121, 24], [114, 22], [109, 17], [101, 15], [97, 9], [88, 21], [81, 8], [75, 8], [70, 22], [65, 25], [58, 23], [51, 27], [45, 24], [39, 16], [34, 30], [27, 35], [22, 40], [16, 38], [11, 42], [2, 41], [-4, 43]],
  [[67, 25], [77, 29], [82, 24], [87, 21], [90, 18], [87, 8], [80, 6], [76, 14], [72, 20]],
  [[95, 20], [105, 19], [111, 12], [119, 8], [123, 2], [131, 5], [135, 12], [129, 18], [121, 22], [113, 21], [107, 25]],
  [[113, -11], [122, -10], [132, -12], [143, -17], [151, -25], [154, -34], [148, -39], [138, -38], [129, -34], [121, -28], [115, -21]],
  [[130, 31], [135, 35], [141, 40], [145, 44], [142, 35], [137, 33]],
  [[-180, -68], [-150, -72], [-110, -70], [-70, -74], [-30, -69], [10, -73], [55, -70], [95, -74], [140, -69], [180, -72], [180, -90], [-180, -90]],
];

function smoothNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const fadeX = fx * fx * (3 - 2 * fx);
  const fadeY = fy * fy * (3 - 2 * fy);
  const hash = (px, py) => {
    const value = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453;
    return (value - Math.floor(value)) * 2 - 1;
  };
  const top = THREE.MathUtils.lerp(hash(ix, iy), hash(ix + 1, iy), fadeX);
  const bottom = THREE.MathUtils.lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fadeX);
  return THREE.MathUtils.lerp(top, bottom, fadeY);
}

function pointInOutline(longitude, latitude, outline) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i, i += 1) {
    const [xi, yi] = outline[i];
    const [xj, yj] = outline[j];
    const crosses = (yi > latitude) !== (yj > latitude)
      && longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function ridgeStrength(longitude, latitude) {
  const ridge = (centerLongitude, centerLatitude, width, span) => {
    const latitudeFalloff = Math.max(0, 1 - Math.abs(latitude - centerLatitude) / span);
    const longitudeDistance = (longitude - centerLongitude) / width;
    return Math.exp(-longitudeDistance * longitudeDistance * 2) * latitudeFalloff;
  };

  return Math.max(
    ridge(-72 + latitude * 0.07, -22, 2.8, 34),
    ridge(-108 + (latitude - 40) * 0.18, 42, 3.8, 24),
    ridge(80 + (latitude - 30) * 0.55, 29, 5, 7),
    ridge(10, 46, 9, 4),
    ridge(35 + latitude * 0.08, -2, 4.5, 27)
  );
}

function createEarthTextures() {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  const heights = new Uint8Array(width * height);
  const terrainHeights = new Float32Array(width * height);

  for (let y = 0; y < height; y += 1) {
    const latitude = 90 - (y / height) * 180;
    const lat = Math.abs(latitude) / 90;
    for (let x = 0; x < width; x += 1) {
      const longitude = (x / width) * 360 - 180;
      const index = y * width + x;
      const coastNoise = smoothNoise(x * 0.018, y * 0.018, 2) * 2.8
        + smoothNoise(x * 0.052, y * 0.052, 8) * 1.15;
      const isLand = continentOutlines.some((outline) =>
        pointInOutline(longitude + coastNoise, latitude + coastNoise * 0.55, outline)
      );
      const broad = smoothNoise(x * 0.009, y * 0.012, 3);
      const detail = smoothNoise(x * 0.045, y * 0.055, 13);
      const fine = smoothNoise(x * 0.16, y * 0.19, 21);
      const mountains = isLand ? ridgeStrength(longitude, latitude) : 0;
      const offset = index * 4;

      if (isLand) {
        const elevation = broad * 0.38 + detail * 0.32 + fine * 0.18 + mountains * 0.48;
        const latitudeTint = THREE.MathUtils.clamp((lat - 0.43) * 1.5, 0, 1);
        const base = elevation > 0.32 ? [151, 165, 112] : [79, 133, 87];
        const dark = elevation < -0.18 ? [40, 90, 58] : base;
        const brightness = 0.78 + (elevation + 1) * 0.24;
        image.data[offset] = THREE.MathUtils.lerp(dark[0], 205, latitudeTint * 0.48) * brightness;
        image.data[offset + 1] = THREE.MathUtils.lerp(dark[1], 211, latitudeTint * 0.48) * brightness;
        image.data[offset + 2] = THREE.MathUtils.lerp(dark[2], 190, latitudeTint * 0.48) * brightness;
        heights[index] = Math.round(145 + elevation * 48);
        terrainHeights[index] = 0.018 + (elevation + 1) * 0.065 + mountains * 0.1;
      } else {
        const depth = smoothNoise(x * 0.014, y * 0.018, 31) * 0.5
          + smoothNoise(x * 0.07, y * 0.08, 39) * 0.16;
        image.data[offset] = 15 + (depth + 1) * 9;
        image.data[offset + 1] = 55 + (depth + 1) * 17;
        image.data[offset + 2] = 47 + (depth + 1) * 13;
        heights[index] = Math.round(88 + depth * 7);
        terrainHeights[index] = -0.012 + depth * 0.008;
      }
      image.data[offset + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = width;
  heightCanvas.height = height;
  const heightContext = heightCanvas.getContext('2d');
  const heightImage = heightContext.createImageData(width, height);
  for (let i = 0; i < heights.length; i += 1) {
    const offset = i * 4;
    heightImage.data[offset] = heights[i];
    heightImage.data[offset + 1] = heights[i];
    heightImage.data[offset + 2] = heights[i];
    heightImage.data[offset + 3] = 255;
  }
  heightContext.putImageData(heightImage, 0, 0);

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 512;
  cloudCanvas.height = 256;
  const cloudContext = cloudCanvas.getContext('2d');
  const cloudImage = cloudContext.createImageData(cloudCanvas.width, cloudCanvas.height);
  for (let y = 0; y < cloudCanvas.height; y += 1) {
    for (let x = 0; x < cloudCanvas.width; x += 1) {
      const cloud = smoothNoise(x * 0.035, y * 0.05, 47) * 0.55
        + smoothNoise(x * 0.11, y * 0.14, 59) * 0.32
        + smoothNoise(x * 0.28, y * 0.32, 67) * 0.13;
      const amount = THREE.MathUtils.smoothstep(cloud, 0.05, 0.56);
      const offset = (y * cloudCanvas.width + x) * 4;
      cloudImage.data[offset] = 208;
      cloudImage.data[offset + 1] = 238;
      cloudImage.data[offset + 2] = 209;
      cloudImage.data[offset + 3] = Math.round(amount * 140);
    }
  }
  cloudContext.putImageData(cloudImage, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const bumpMap = new THREE.CanvasTexture(heightCanvas);
  bumpMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return { texture, bumpMap, cloudMap, terrainHeights, width, height };
}

const earthTextures = createEarthTextures();
const globeRadius = 3;

function getTerrainHeight(latitude, longitude) {
  const x = ((((longitude + 180) / 360) * earthTextures.width) % earthTextures.width + earthTextures.width)
    % earthTextures.width;
  const y = THREE.MathUtils.clamp(((90 - latitude) / 180) * (earthTextures.height - 1), 0, earthTextures.height - 1);
  const x0 = Math.floor(x);
  const x1 = (x0 + 1) % earthTextures.width;
  const y0 = Math.floor(y);
  const y1 = Math.min(y0 + 1, earthTextures.height - 1);
  const top = THREE.MathUtils.lerp(
    earthTextures.terrainHeights[y0 * earthTextures.width + x0],
    earthTextures.terrainHeights[y0 * earthTextures.width + x1],
    x - x0
  );
  const bottom = THREE.MathUtils.lerp(
    earthTextures.terrainHeights[y1 * earthTextures.width + x0],
    earthTextures.terrainHeights[y1 * earthTextures.width + x1],
    x - x0
  );
  return THREE.MathUtils.lerp(top, bottom, y - y0);
}

function createTerrainGeometry(offset = 0, elevationScale = 1, clampOcean = false) {
  const geometry = new THREE.SphereGeometry(globeRadius, 384, 192);
  const positions = geometry.attributes.position;
  const uvs = geometry.attributes.uv;

  for (let i = 0; i < positions.count; i += 1) {
    const u = uvs.getX(i);
    const v = uvs.getY(i);
    const x = u * earthTextures.width;
    const y = (1 - v) * (earthTextures.height - 1);
    const x0 = Math.floor(x) % earthTextures.width;
    const x1 = (x0 + 1) % earthTextures.width;
    const y0 = Math.floor(y);
    const y1 = Math.min(y0 + 1, earthTextures.height - 1);
    const xMix = x - Math.floor(x);
    const yMix = y - y0;
    const top = THREE.MathUtils.lerp(
      earthTextures.terrainHeights[y0 * earthTextures.width + x0],
      earthTextures.terrainHeights[y0 * earthTextures.width + x1],
      xMix
    );
    const bottom = THREE.MathUtils.lerp(
      earthTextures.terrainHeights[y1 * earthTextures.width + x0],
      earthTextures.terrainHeights[y1 * earthTextures.width + x1],
      xMix
    );
    const elevation = THREE.MathUtils.lerp(top, bottom, yMix);
    const length = Math.sqrt(
      positions.getX(i) ** 2 + positions.getY(i) ** 2 + positions.getZ(i) ** 2
    );
    const relief = clampOcean ? Math.max(0, elevation) * elevationScale : elevation * elevationScale;
    const radius = globeRadius + offset + relief;
    positions.setXYZ(
      i,
      (positions.getX(i) / length) * radius,
      (positions.getY(i) / length) * radius,
      (positions.getZ(i) / length) * radius
    );
  }

  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

const globe = new THREE.Mesh(
  createTerrainGeometry(),
  new THREE.MeshStandardMaterial({
    map: earthTextures.texture,
    bumpMap: earthTextures.bumpMap,
    bumpScale: 0.018,
    roughness: 0.94,
    metalness: 0,
  })
);
globeGroup.add(globe);

const clouds = new THREE.Mesh(
  createTerrainGeometry(0.035, 0.9, true),
  new THREE.MeshStandardMaterial({
    map: earthTextures.cloudMap,
    transparent: true,
    opacity: 0.38,
    roughness: 1,
    depthWrite: false,
  })
);
clouds.rotation.set(0.08, 0.1, 0);
globeGroup.add(clouds);

const atmosphere = new THREE.Mesh(
  createTerrainGeometry(0.065, 0.9, true),
  new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 2.4);
        gl_FragColor = vec4(vec3(0.48, 0.82, 0.57), fresnel * 0.48);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  })
);
globeGroup.add(atmosphere);

function latLonToVector(latitude, longitude) {
  const lat = THREE.MathUtils.degToRad(latitude);
  const lon = THREE.MathUtils.degToRad(longitude);
  const radius = globeRadius + getTerrainHeight(latitude, longitude) + 0.025;
  return new THREE.Vector3(
    radius * Math.cos(lat) * Math.cos(lon),
    radius * Math.sin(lat),
    -radius * Math.cos(lat) * Math.sin(lon)
  );
}

const markerData = [
  { id: 'arctic', number: '1', label: 'ARCTIC', position: latLonToVector(72, 12) },
  { id: 'forest', number: '2', label: 'FOREST', position: latLonToVector(-8, -62) },
  { id: 'ocean', number: '3', label: 'OCEAN', position: latLonToVector(-28, 105) },
];

const markerObjects = markerData.map((marker) => {
  const group = new THREE.Group();
  group.position.copy(marker.position);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.17, 24),
    new THREE.MeshBasicMaterial({
      color: '#dfff72',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    })
  );
  ring.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    marker.position.clone().normalize()
  );
  group.add(ring);

  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 16, 16),
    new THREE.MeshBasicMaterial({ color: '#ffffff' })
  );
  dot.position.copy(marker.position.clone().normalize().multiplyScalar(0.01));
  group.add(dot);
  globeGroup.add(group);

  const label = document.createElement('span');
  label.className = 'marker-label';
  label.textContent = marker.number;
  markerLayer.appendChild(label);
  marker.labelElement = label;
  return { ...marker, ring, group, label };
});

const signalDetails = {
  arctic: {
    number: '01',
    title: 'Arctic',
    text: 'Sea ice is retreating, reshaping habitats and accelerating warming as darker ocean replaces reflective ice.',
  },
  forest: {
    number: '02',
    title: 'Forest',
    text: 'Healthy forests store carbon, protect biodiversity and help communities adapt as rainfall patterns become less predictable.',
  },
  ocean: {
    number: '03',
    title: 'Ocean',
    text: 'Warmer, more acidic seas threaten reefs and fisheries while slowing the ocean’s ability to absorb heat and carbon.',
  },
};

document.querySelectorAll('.signal-control').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.signal-control').forEach((item) => {
      item.classList.remove('active');
      item.setAttribute('aria-pressed', 'false');
    });
    button.classList.add('active');
    button.setAttribute('aria-pressed', 'true');

    const detail = signalDetails[button.dataset.signal];
    document.querySelector('#signal-number').textContent = detail.number;
    document.querySelector('#signal-kicker').textContent = detail.title;
    document.querySelector('#signal-text').textContent = detail.text;
  });
});

const actionDetails = {
  emissions: 'This week, choose one lower-carbon trip and replace it with walking, cycling or public transport.',
  resilience: 'Check how extreme heat, flooding or drought could affect your area, then help prepare a household or neighbour plan.',
  local: 'Join or start a small community project — from a tree planting day to a neighbourhood repair or energy-saving event.',
};

document.querySelectorAll('.action-card').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.action-card').forEach((item) => {
      item.classList.remove('active');
      item.setAttribute('aria-pressed', 'false');
    });
    button.classList.add('active');
    button.setAttribute('aria-pressed', 'true');
    document.querySelector('#next-move-text').textContent = actionDetails[button.dataset.action];
  });
});

const state = {
  dragging: false,
  targetRotationX: globeGroup.rotation.x,
  targetRotationY: globeGroup.rotation.y,
  previousX: 0,
  previousY: 0,
  velocityX: 0,
  velocityY: 0,
};

renderer.domElement.style.cursor = 'grab';

renderer.domElement.addEventListener('pointerdown', (event) => {
  state.dragging = true;
  state.previousX = event.clientX;
  state.previousY = event.clientY;
  state.velocityX = 0;
  state.velocityY = 0;
  renderer.domElement.setPointerCapture(event.pointerId);
  renderer.domElement.style.cursor = 'grabbing';
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (!state.dragging) return;
  const deltaX = event.clientX - state.previousX;
  const deltaY = event.clientY - state.previousY;
  state.targetRotationY += deltaX * 0.008;
  state.targetRotationX += deltaY * 0.008;
  state.velocityY = deltaX * 0.0008;
  state.velocityX = deltaY * 0.0008;
  state.previousX = event.clientX;
  state.previousY = event.clientY;
});

const endDrag = (event) => {
  if (!state.dragging) return;
  state.dragging = false;
  if (event.pointerId && renderer.domElement.hasPointerCapture(event.pointerId)) {
    renderer.domElement.releasePointerCapture(event.pointerId);
  }
  renderer.domElement.style.cursor = 'grab';
};

renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);

const resize = () => {
  const width = host.clientWidth;
  const height = host.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
};

window.addEventListener('resize', resize);
resize();

const projected = new THREE.Vector3();
const animate = () => {
  if (!state.dragging) {
    state.targetRotationY += 0.0011 + state.velocityY;
    state.targetRotationX += state.velocityX;
    state.velocityX *= 0.94;
    state.velocityY *= 0.94;
  }

  globeGroup.rotation.y += (state.targetRotationY - globeGroup.rotation.y) * 0.1;
  globeGroup.rotation.x += (state.targetRotationX - globeGroup.rotation.x) * 0.1;

  const width = host.clientWidth;
  const height = host.clientHeight;
  markerObjects.forEach((marker) => {
    marker.group.getWorldPosition(projected);
    const markerWorldPosition = projected.clone();
    projected.project(camera);
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    marker.labelElement.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;

    const cameraDirection = camera.position.clone().sub(markerWorldPosition).normalize();
    const surfaceNormal = markerWorldPosition.sub(globeGroup.position).normalize();
    const visible = surfaceNormal.dot(cameraDirection) > 0
      && projected.z < 1
      && projected.x > -1.05
      && projected.x < 1.05
      && projected.y > -1.05
      && projected.y < 1.05;
    marker.labelElement.classList.toggle('visible', visible);
  });

  renderer.render(scene, camera);
};

renderer.setAnimationLoop(animate);
