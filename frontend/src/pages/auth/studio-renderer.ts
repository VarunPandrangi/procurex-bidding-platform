import {
  ACESFilmicToneMapping, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshPhysicalMaterial, PerspectiveCamera, PMREMGenerator, Scene, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function plate(
  model: Group, size: [number, number, number], material: MeshPhysicalMaterial,
  position: [number, number, number], bevel: number,
) {
  const part = new Mesh(new RoundedBoxGeometry(...size, 4, bevel), material);
  part.position.set(...position);
  model.add(part);
  return part;
}

function makeModel() {
  const model = new Group();
  const titanium = new MeshPhysicalMaterial({ color: '#80a9c3', metalness: .72, roughness: .34, clearcoat: .42 });
  const porcelain = new MeshPhysicalMaterial({ color: '#d8e6ee', metalness: .36, roughness: .41, clearcoat: .36 });
  const edge = new MeshPhysicalMaterial({ color: '#4b8bb6', metalness: .85, roughness: .28 });
  const inks = new MeshPhysicalMaterial({ color: '#153e53', metalness: .22, roughness: .42 });
  const seal = new MeshPhysicalMaterial({ color: '#e5ac58', metalness: .86, roughness: .28 });

  for (const [x, y, z] of [[-.43, -.28, -.7], [-.22, -.15, -.18], [0, 0, .4]]) {
    plate(model, [1.48, 1.84, .11], edge, [x, y, z], .035);
    plate(model, [1.43, 1.79, .065], z > 0 ? porcelain : titanium, [x, y, z + .062], .029);
  }
  for (const [row, width] of [.95, .74, .95, .52].entries()) {
    plate(model, [width, .026, .012], inks, [-.51 + width / 2, .46 - row * .19, .502], .005);
  }
  const mark = new Mesh(new CylinderGeometry(.21, .22, .09, 48), seal);
  mark.rotation.x = Math.PI / 2;
  mark.position.set(.28, -.42, .54);
  model.add(mark);
  return model;
}

export function mountStudio(element: HTMLElement) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, .1, 30);
  camera.position.set(0, .32, 6.5);
  const environment = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const reflections = pmrem.fromScene(environment, .04);
  scene.environment = reflections.texture;
  environment.dispose();
  pmrem.dispose();

  const key = new DirectionalLight('#fff1db', 3.1);
  key.position.set(2.2, 2, 4);
  const edge = new DirectionalLight('#95cffe', 4);
  edge.position.set(-4, 1.5, 2);
  const model = makeModel();
  scene.add(model, key, edge, new HemisphereLight('#dbe7f2', '#362e25', 1.3));

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const start = performance.now();
  let visible = true;
  let frame: number;
  let pointerX = 0;
  let pointerY = 0;
  let lastPose = '';

  function render(time: number) {
    const fixed = reduced.matches;
    const opening = fixed ? 0 : Math.max(0, 1 - (time - start) / 2260) ** 3;
    model.rotation.set(-.28 + (fixed ? 0 : pointerY * .6) + opening * .43,
      -.48 + (fixed ? 0 : pointerX * .8) + opening * 1.32, -.23 + opening * .18);
    edge.position.x = -4 + opening * 5.5 + (fixed ? 0 : pointerX * 3);
    renderer.render(scene, camera);
  }

  function animate(time: number) {
    const pose = `${reduced.matches}:${pointerX}:${pointerY}`;
    if (visible && !document.hidden && (pose !== lastPose || (!reduced.matches && time - start < 2260))) {
      render(time);
      lastPose = pose;
    }
    frame = requestAnimationFrame(animate);
  }

  const resize = new ResizeObserver(([{ contentRect: { width, height } }]) => {
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.position.z = camera.aspect < 1 ? 6.5 / camera.aspect : 6.5;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render(performance.now());
    element.dataset.ready = 'true';
  });
  const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
  function point(event: PointerEvent) {
    const bounds = element.getBoundingClientRect();
    pointerX = (event.clientX - bounds.left) / bounds.width - .5;
    pointerY = (event.clientY - bounds.top) / bounds.height - .5;
  }
  function center() { pointerX = pointerY = 0; }

  element.append(renderer.domElement);
  resize.observe(element);
  visibility.observe(element);
  element.addEventListener('pointermove', point);
  element.addEventListener('pointerleave', center);
  frame = requestAnimationFrame(animate);

  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    visibility.disconnect();
    element.removeEventListener('pointermove', point);
    element.removeEventListener('pointerleave', center);
    const materials = new Set<MeshPhysicalMaterial>();
    model.traverse(object => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        materials.add(object.material);
      }
    });
    materials.forEach(material => material.dispose());
    reflections.dispose();
    renderer.dispose();
    renderer.domElement.remove();
    delete element.dataset.ready;
  };
}
