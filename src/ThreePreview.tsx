import type * as THREE from 'three';
import { completePalette } from './palette';
import type { BeadProject } from './types';

const { useEffect, useMemo, useRef, useState } = React;
const SPACING = 0.72;
const BEAD_HEIGHT = 0.62;

type Props = {
  project: BeadProject;
  title: string;
  emptyLabel: string;
  unavailableLabel: string;
  closeLabel: string;
  expandLabel: string;
};

export default function ThreePreview({ project, title, emptyLabel, unavailableLabel, closeLabel, expandLabel }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const modalHostRef = useRef<HTMLDivElement | null>(null);
  const expandRef = useRef<HTMLButtonElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [inView, setInView] = useState(false);
  const [preview, setPreview] = useState<ReturnType<typeof createPreview>>();
  const [unavailable, setUnavailable] = useState(false);
  const { width, height, settings } = project;
  const source = inView ? project.layers : null;
  const { layers, count } = useMemo(() => {
    const layers = source?.filter((layer) => layer.visible) ?? [];
    let count = 0;
    for (const layer of layers) {
      for (const cell of layer.cells) if (cell) count++;
    }
    return { layers, count };
  }, [source]);
  const hasBeads = count > 0;
  const pixel = settings.beadDisplayMode === 'pixel';

  useEffect(() => {
    const host = expanded ? modalHostRef.current : hostRef.current;
    if (!host) return;
    const observer = new IntersectionObserver((entries) => {
      // A drawer close and a breakpoint change can arrive in the same callback.
      const visible = entries[entries.length - 1].isIntersecting;
      setInView(visible);
      if (expanded && !visible) setExpanded(false);
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, [expanded]);

  useEffect(() => {
    if (!hasBeads || preview || unavailable) return;
    let cancelled = false;
    import('three')
      .then((three) => {
        if (!cancelled) setPreview(createPreview(three));
      })
      .catch((error) => {
        console.warn('3D preview could not start.', error);
        if (!cancelled) setUnavailable(true);
      });
    return () => { cancelled = true; };
  }, [hasBeads, preview, unavailable]);

  useEffect(() => () => preview?.dispose(), [preview]);

  useEffect(() => {
    const host = expanded ? modalHostRef.current : hostRef.current;
    if (host && hasBeads) return preview?.attach(host);
  }, [preview, expanded, hasBeads]);

  useEffect(
    () => preview?.update(layers, width, height, count, pixel),
    [preview, layers, width, height, count, pixel],
  );

  useEffect(() => {
    if (!expanded) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setExpanded(false);
      // Close is the dialog's only keyboard control.
      if (event.key === 'Tab') event.preventDefault();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      expandRef.current?.focus({ preventScroll: true });
    };
  }, [expanded]);

  const empty = (!hasBeads || unavailable) && (
    <div className="three-preview-empty">
      <div className="three-preview-empty-icon" aria-hidden="true">
        <span /><span /><span /><span />
      </div>
      <p>{hasBeads ? unavailableLabel : emptyLabel}</p>
    </div>
  );

  return (
    <>
      <div className="three-preview" ref={hostRef} aria-label={title}>
        {empty || (preview && (
          <button
            ref={expandRef}
            className="preview-expand-button"
            title={expandLabel}
            aria-label={expandLabel}
            onClick={() => setExpanded(true)}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M7.5 3.5H3.5v4M12.5 3.5h4v4M7.5 16.5H3.5v-4M12.5 16.5h4v-4" />
              <path d="M3.8 3.8l4.4 4.4M16.2 3.8l-4.4 4.4M3.8 16.2l4.4-4.4M16.2 16.2l-4.4-4.4" />
            </svg>
          </button>
        ))}
      </div>
      {expanded && (
        <div className="three-preview-modal" role="dialog" aria-modal="true" aria-label={title}>
          <div className="three-preview-modal-panel">
            <div className="three-preview-modal-bar">
              <strong>{title}</strong>
              <button autoFocus onClick={() => setExpanded(false)}>{closeLabel}</button>
            </div>
            <div className="three-preview-modal-stage" ref={modalHostRef}>{empty}</div>
          </div>
        </div>
      )}
    </>
  );
}

function createPreview(three: typeof THREE) {
  const renderer = new three.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  const scene = new three.Scene();
  const camera = new three.PerspectiveCamera(36, 1, 0.1, 1000);
  const light = new three.DirectionalLight(0xffffff, 1.6);
  light.position.set(-2, 4, 1);
  scene.add(light, new three.AmbientLight(0xffffff, 1.74));

  const colors = new Map(completePalette.map(({ id, hex }) => [id, new three.Color(hex)]));
  const material = new three.MeshLambertMaterial({ toneMapped: false });
  const matrix = new three.Matrix4();
  const half = new three.Vector3();
  const corner = new three.Vector3();
  const inverse = new three.Quaternion();
  const scale = 1.08 / Math.tan(three.MathUtils.degToRad(camera.fov / 2));
  let mesh: THREE.InstancedMesh | undefined;
  let segments = -1;
  let viewport: DOMRectReadOnly | undefined;
  const size = new three.Vector2();
  let frame = 0;
  let yaw = -0.12;
  let pitch = 0.95;

  function draw() {
    if (frame || !viewport) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!mesh || !viewport?.width || !viewport.height) return;
      const { width, height } = viewport;
      const aspect = width / height;
      if (size.x !== width || size.y !== height) {
        size.set(width, height);
        renderer.setSize(width, height, false);
      }
      camera.rotation.set(-pitch, yaw, 0, 'YXZ');

      // Fit all eight corners in perspective, keeping the user's zoom independent.
      inverse.copy(camera.quaternion).invert();
      let distance = 0;
      for (const x of [-half.x, half.x]) {
        for (const y of [-half.y, half.y]) {
          for (const z of [-half.z, half.z]) {
            corner.set(x, y, z).applyQuaternion(inverse);
            const extent = Math.max(Math.abs(corner.x) / aspect, Math.abs(corner.y));
            distance = Math.max(distance, corner.z + extent * scale);
          }
        }
      }
      const far = Math.max(1000, Math.ceil(distance + half.length() + 1));
      if (camera.aspect !== aspect || camera.far !== far) {
        camera.aspect = aspect;
        camera.far = far;
        camera.updateProjectionMatrix();
      }
      camera.position.set(0, 0, distance).applyQuaternion(camera.quaternion);
      renderer.render(scene, camera);
    });
  }

  let lastX = 0;
  let lastY = 0;
  canvas.onpointerdown = (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    lastX = event.clientX;
    lastY = event.clientY;
  };
  canvas.onpointermove = (event) => {
    if (!canvas.hasPointerCapture(event.pointerId)) return;
    yaw -= (event.clientX - lastX) * 0.01;
    pitch += (event.clientY - lastY) * 0.008;
    lastX = event.clientX;
    lastY = event.clientY;
    draw();
  };
  canvas.onwheel = (event) => {
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : 16);
    camera.zoom = three.MathUtils.clamp(camera.zoom * Math.exp(-delta * 0.001), 0.35, 6);
    camera.updateProjectionMatrix();
    draw();
  };
  canvas.addEventListener('webglcontextrestored', draw);

  function attach(host: HTMLElement) {
    host.appendChild(canvas);
    const observer = new ResizeObserver(([entry]) => {
      viewport = entry.contentRect;
      draw();
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
      viewport = undefined;
      canvas.remove();
    };
  }

  function disposeMesh() {
    if (!mesh) return;
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.dispose();
    mesh = undefined;
  }

  // Reuse buffers across quick undo/redo, then release hidden or oversized meshes.
  function releaseLater(rebuild?: () => void) {
    const timer = window.setTimeout(() => {
      disposeMesh();
      renderer.renderLists.dispose();
      renderer.resetState();
      rebuild?.();
    }, 1500);
    return () => window.clearTimeout(timer);
  }

  function update(layers: BeadProject['layers'], width: number, height: number, count: number, pixel: boolean) {
    if (!count) return mesh && releaseLater();
    // One draw call for all colors. Grow in batches so strokes can reuse GPU buffers.
    const detail = pixel ? 0 : count > 3000 ? 10 : 20;
    const capacity = Math.max(64, three.MathUtils.ceilPowerOfTwo(count));
    if (!mesh || count > mesh.instanceMatrix.count || pixel !== (segments === 0)) {
      disposeMesh();
      segments = detail;
      mesh = new three.InstancedMesh(beadGeometry(three, segments), material, capacity);
      mesh.frustumCulled = false;
      scene.add(mesh);
    }

    half.set(width * SPACING / 2, layers.length * BEAD_HEIGHT / 2, height * SPACING / 2);
    let index = 0;
    for (const [level, layer] of layers.entries()) {
      const y = (level + 0.5) * BEAD_HEIGHT - half.y;
      for (let i = 0; i < layer.cells.length; i++) {
        const id = layer.cells[i];
        const color = id && colors.get(id);
        if (!color) continue;
        const x = (i % width + 0.5) * SPACING - half.x;
        const z = (Math.floor(i / width) + 0.5) * SPACING - half.z;
        mesh.setMatrixAt(index, matrix.makeTranslation(x, y, z));
        mesh.setColorAt(index, color);
        index++;
      }
    }
    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    draw();
    if (mesh.instanceMatrix.count > capacity * 2 || detail !== segments) {
      return releaseLater(() => update(layers, width, height, count, pixel));
    }
  }

  function dispose() {
    cancelAnimationFrame(frame);
    disposeMesh();
    material.dispose();
    renderer.dispose();
  }

  return { attach, update, dispose };
}

function beadGeometry(three: typeof THREE, segments: number) {
  if (!segments) return new three.BoxGeometry(BEAD_HEIGHT, BEAD_HEIGHT, BEAD_HEIGHT);

  // Rotate a bevelled, hollow cross-section around the vertical axis.
  const h = BEAD_HEIGHT / 2;
  const profile = [
    [0.33, -h + 0.02], [0.33, h - 0.02], [0.31, h], [0.16, h],
    [0.14, h - 0.02], [0.14, -h + 0.02], [0.16, -h], [0.31, -h],
    [0.33, -h + 0.02],
  ];
  return new three.LatheGeometry(profile.map(([x, y]) => new three.Vector2(x, y)), segments);
}
