import './styles.css';
import * as THREE from 'three';
import countryEmissions from './country-emissions-2025.json';
import landData from './land-outlines.json';

const host = document.querySelector('#canvas-target');
const markerLayer = document.querySelector('#marker-labels');
const topbar = document.querySelector('.topbar');
const navToggle = topbar.querySelector('.nav-toggle');
const navigation = topbar.querySelector('.nav');

function closeNavigation() {
  topbar.classList.remove('menu-open');
  navToggle.setAttribute('aria-expanded', 'false');
  navToggle.setAttribute('aria-label', 'Open navigation menu');
}

navToggle.addEventListener('click', () => {
  const isExpanded = navToggle.getAttribute('aria-expanded') === 'true';
  topbar.classList.toggle('menu-open', !isExpanded);
  navToggle.setAttribute('aria-expanded', String(!isExpanded));
  navToggle.setAttribute('aria-label', isExpanded ? 'Open navigation menu' : 'Close navigation menu');
});

topbar.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', closeNavigation);
});

document.addEventListener('click', (event) => {
  if (navToggle.getAttribute('aria-expanded') === 'true' && !topbar.contains(event.target)) {
    closeNavigation();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && navToggle.getAttribute('aria-expanded') === 'true') {
    closeNavigation();
    navToggle.focus();
  }
});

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
  const landCanvas = document.createElement('canvas');
  landCanvas.width = width;
  landCanvas.height = height;
  const landContext = landCanvas.getContext('2d');
  landContext.fillStyle = '#fff';

  landData.outlines.forEach((outline) => {
    landContext.beginPath();
    outline.forEach(([longitude, latitude], index) => {
      const x = ((longitude + 180) / 360) * width;
      const y = ((90 - latitude) / 180) * height;
      if (index === 0) landContext.moveTo(x, y);
      else landContext.lineTo(x, y);
    });
    landContext.closePath();
    landContext.fill();
  });

  const landPixels = landContext.getImageData(0, 0, width, height).data;

  for (let y = 0; y < height; y += 1) {
    const latitude = 90 - (y / height) * 180;
    const lat = Math.abs(latitude) / 90;
    for (let x = 0; x < width; x += 1) {
      const longitude = (x / width) * 360 - 180;
      const index = y * width + x;
      const isLand = landPixels[index * 4 + 3] > 0;
      const broad = smoothNoise(x * 0.009, y * 0.012, 3);
      const detail = smoothNoise(x * 0.045, y * 0.055, 13);
      const fine = smoothNoise(x * 0.16, y * 0.19, 21);
      const mountains = isLand ? ridgeStrength(longitude, latitude) : 0;
      const offset = index * 4;

      if (isLand && latitude < -60) {
        image.data[offset] = 245;
        image.data[offset + 1] = 249;
        image.data[offset + 2] = 250;
      } else if (isLand) {
        const elevation = broad * 0.38 + detail * 0.32 + fine * 0.18 + mountains * 0.48;
        const latitudeTint = THREE.MathUtils.clamp((lat - 0.43) * 1.5, 0, 1);
        const base = elevation > 0.32 ? [151, 165, 112] : [79, 133, 87];
        const dark = elevation < -0.18 ? [40, 90, 58] : base;
        const brightness = 0.78 + (elevation + 1) * 0.24;
        image.data[offset] = THREE.MathUtils.lerp(dark[0], 205, latitudeTint * 0.48) * brightness;
        image.data[offset + 1] = THREE.MathUtils.lerp(dark[1], 211, latitudeTint * 0.48) * brightness;
        image.data[offset + 2] = THREE.MathUtils.lerp(dark[2], 190, latitudeTint * 0.48) * brightness;
      } else {
        const depth = smoothNoise(x * 0.014, y * 0.018, 31) * 0.5
          + smoothNoise(x * 0.07, y * 0.08, 39) * 0.16;
        image.data[offset] = 8 + (depth + 1) * 7;
        image.data[offset + 1] = 25 + (depth + 1) * 13;
        image.data[offset + 2] = 70 + (depth + 1) * 20;
      }
      image.data[offset + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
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
  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return { texture, cloudMap };
}

const earthTextures = createEarthTextures();
const globeRadius = 3;

function createSphereGeometry(offset = 0) {
  return new THREE.SphereGeometry(globeRadius + offset, 384, 192);
}

const globe = new THREE.Mesh(
  createSphereGeometry(),
  new THREE.MeshStandardMaterial({
    map: earthTextures.texture,
    roughness: 0.94,
    metalness: 0,
  })
);
globeGroup.add(globe);

const clouds = new THREE.Mesh(
  createSphereGeometry(0.035),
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
  createSphereGeometry(0.065),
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
  const radius = globeRadius + 0.025;
  return new THREE.Vector3(
    radius * Math.cos(lat) * Math.cos(lon),
    radius * Math.sin(lat),
    -radius * Math.cos(lat) * Math.sin(lon)
  );
}

const graticule = new THREE.Group();
const graticuleMaterial = new THREE.LineBasicMaterial({
  color: '#a9c8dd',
  transparent: true,
  opacity: 0.3,
  depthWrite: false,
});

for (let latitude = -75; latitude <= 75; latitude += 15) {
  const points = [];
  for (let longitude = -180; longitude <= 180; longitude += 2) {
    points.push(latLonToVector(latitude, longitude));
  }
  graticule.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    graticuleMaterial
  ));
}

for (let longitude = -180; longitude < 180; longitude += 15) {
  const points = [];
  for (let latitude = -90; latitude <= 90; latitude += 2) {
    points.push(latLonToVector(latitude, longitude));
  }
  graticule.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    graticuleMaterial
  ));
}

globeGroup.add(graticule);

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

  const label = document.createElement('button');
  label.type = 'button';
  label.className = 'marker-label';
  label.textContent = marker.number;
  label.dataset.signal = marker.id;
  label.setAttribute('aria-label', `Show ${marker.label.toLowerCase()} climate signal`);
  label.setAttribute('aria-pressed', 'false');
  label.disabled = true;
  markerLayer.appendChild(label);
  marker.labelElement = label;
  return { ...marker, ring, group, label };
});

const emissionsMap = document.querySelector('#emissions-map');
const emissionsCountry = document.querySelector('#emissions-country');
const emissionsValue = document.querySelector('#emissions-value');
const svgNamespace = 'http://www.w3.org/2000/svg';
const formatMegatonnes = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

function emissionsColor(value) {
  if (value === null) return '#d9e3dc';
  if (value < 10_000_000) return '#e8f0df';
  if (value < 100_000_000) return '#c7dfbb';
  if (value < 500_000_000) return '#f2dc7f';
  if (value < 1_000_000_000) return '#f3aa61';
  if (value < 5_000_000_000) return '#e56b46';
  return '#ad3540';
}

function showCountryEmissions(country) {
  emissionsCountry.textContent = country.name;
  emissionsValue.textContent = country.emissions === null
    ? `No emissions data available for ${countryEmissions.year}.`
    : `${formatMegatonnes.format(country.emissions / 1_000_000)} Mt CO₂ in ${countryEmissions.year}`;
}

countryEmissions.countries.forEach((country) => {
  const path = document.createElementNS(svgNamespace, 'path');
  path.setAttribute('d', country.path);
  path.setAttribute('class', 'emissions-country');
  path.setAttribute('data-country-code', country.code);
  path.setAttribute('fill', emissionsColor(country.emissions));
  path.setAttribute('fill-rule', 'evenodd');
  path.setAttribute('tabindex', '0');
  path.setAttribute('role', 'button');
  path.setAttribute('aria-label', country.emissions === null
    ? `${country.name}: no emissions data for ${countryEmissions.year}`
    : `${country.name}: ${formatMegatonnes.format(country.emissions / 1_000_000)} megatonnes of CO₂ in ${countryEmissions.year}`);
  path.addEventListener('mouseenter', () => showCountryEmissions(country));
  path.addEventListener('focus', () => showCountryEmissions(country));
  path.addEventListener('click', () => showCountryEmissions(country));
  path.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      showCountryEmissions(country);
    }
  });
  emissionsMap.appendChild(path);
});

const rankedCountries = countryEmissions.countries
  .filter((country) => country.emissions !== null && country.emissions > 0 && country.code !== 'ATA')
  .sort((a, b) => a.emissions - b.emissions);
const emitterRankings = {
  top: rankedCountries.slice(-10).reverse(),
  lowest: rankedCountries.slice(0, 10),
};
const emitterFilterButtons = document.querySelectorAll('[data-emissions-filter]');
const emitterRankingPanel = document.querySelector('#emissions-ranking');
const emitterRankingTitle = document.querySelector('#emissions-ranking-title');
const emitterRankingList = document.querySelector('#emissions-ranking-list');
const emitterMapLayout = document.querySelector('#emissions-map-layout');
let activeEmitterFilter = null;

function renderEmitterRanking(filter) {
  if (!filter) {
    emitterRankingPanel.hidden = true;
    emitterRankingList.replaceChildren();
    return;
  }

  const rankingTitle = filter === 'top' ? 'Top 10 emitters' : 'Lowest 10 emitters';
  emitterRankingTitle.textContent = `${rankingTitle} / ${countryEmissions.year}`;
  emitterRankingList.replaceChildren(...emitterRankings[filter].map((country) => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    const value = document.createElement('strong');
    name.textContent = country.name;
    value.textContent = `${formatMegatonnes.format(country.emissions / 1_000_000)} Mt CO₂`;
    item.append(name, value);
    return item;
  }));
  emitterRankingPanel.hidden = false;
}

function updateEmitterFilter(filter) {
  activeEmitterFilter = activeEmitterFilter === filter ? null : filter;
  const activeRanking = activeEmitterFilter ? emitterRankings[activeEmitterFilter] : null;
  const highlightedCountries = activeRanking
    ? new Set(activeRanking.map((country) => country.code))
    : null;
  emitterMapLayout.classList.toggle('has-ranking', Boolean(activeRanking));

  emissionsMap.querySelectorAll('.emissions-country').forEach((path) => {
    const isMuted = highlightedCountries
      && !highlightedCountries.has(path.getAttribute('data-country-code'));
    path.classList.toggle('is-muted', Boolean(isMuted));
  });

  emitterFilterButtons.forEach((button) => {
    const isActive = button.dataset.emissionsFilter === activeEmitterFilter;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });

  renderEmitterRanking(activeRanking ? activeEmitterFilter : null);
}

emitterFilterButtons.forEach((button) => {
  button.addEventListener('click', () => updateEmitterFilter(button.dataset.emissionsFilter));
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

const signalButtons = [...document.querySelectorAll('.signal-controls .signal-control')];
const signalNumber = document.querySelector('#signal-number');
const signalKicker = document.querySelector('#signal-kicker');
const signalText = document.querySelector('#signal-text');
let activeSignalIndex = 0;

function showSignal(index) {
  const button = signalButtons[index];
  const detail = signalDetails[button.dataset.signal];

  signalButtons.forEach((item, itemIndex) => {
    const isActive = itemIndex === index;
    item.classList.toggle('active', isActive);
    item.setAttribute('aria-pressed', String(isActive));
  });
  markerObjects.forEach((marker) => {
    const isActive = marker.id === button.dataset.signal;
    marker.labelElement.classList.toggle('active', isActive);
    marker.labelElement.setAttribute('aria-pressed', String(isActive));
  });

  signalNumber.textContent = detail.number;
  signalKicker.textContent = detail.title;
  signalText.textContent = detail.text;
  activeSignalIndex = index;
}

const signalCycleInterval = window.setInterval(() => {
  showSignal((activeSignalIndex + 1) % signalButtons.length);
}, 5000);

signalButtons.forEach((button, index) => {
  button.addEventListener('click', () => {
    window.clearInterval(signalCycleInterval);
    showSignal(index);
  });
});

markerObjects.forEach((marker) => {
  const signalIndex = signalButtons.findIndex((button) => button.dataset.signal === marker.id);
  marker.labelElement.addEventListener('click', () => {
    window.clearInterval(signalCycleInterval);
    showSignal(signalIndex);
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
    marker.labelElement.disabled = !visible;
  });

  renderer.render(scene, camera);
};

renderer.setAnimationLoop(animate);
