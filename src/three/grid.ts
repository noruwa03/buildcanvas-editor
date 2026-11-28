import * as THREE from 'three';

/**
 * A grid that fades with distance, drawn by a shader so its lines stay one pixel wide at any zoom.
 * The spacing steps by powers of ten as you zoom, with a stronger line every tenth cell.
 */
export function makeGrid() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color('#c9ced6') },
      uCell: { value: 1 },
      uCenter: { value: new THREE.Vector3() },
      uFade: { value: 60 },
      uStrength: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uCell; uniform vec3 uCenter; uniform float uFade; uniform float uStrength;
      varying vec3 vWorld;
      float line(vec2 p, float size) {
        vec2 q = p / size;
        vec2 g = abs(fract(q - 0.5) - 0.5) / max(fwidth(q), vec2(1e-5));
        return 1.0 - min(min(g.x, g.y), 1.0);
      }
      void main() {
        float minor = line(vWorld.xz, uCell);
        float major = line(vWorld.xz, uCell * 10.0);
        float d = length(vWorld.xz - uCenter.xz);
        float fade = 1.0 - smoothstep(uFade * 0.3, uFade, d);
        float a = max(minor * 0.5, major * 0.95) * fade * uStrength;
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.0015;
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return mesh as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
}

/** Spacing for the minor lines at a given camera distance: 0.1, 1, 10, 100 m ... */
export function cellFor(distance: number): number {
  return Math.max(0.1, 10 ** Math.floor(Math.log10(Math.max(0.01, distance) / 6)));
}
