import * as THREE from 'three';

interface Particle {
  alive: boolean;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  rotation: THREE.Euler;
  life: number;
  age: number;
  floor: number;
  size: number;
}

/** A pool of small instanced pieces thrown from a point, falling under gravity. */
class Burst {
  readonly mesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private next = 0;
  private matrix = new THREE.Matrix4();
  private quaternion = new THREE.Quaternion();
  private scale = new THREE.Vector3();
  private gravity: number;

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, gravity: number) {
    this.gravity = gravity;
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        alive: false,
        position: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        rotation: new THREE.Euler(),
        life: 1,
        age: 0,
        floor: 0,
        size: 1,
      });
      this.mesh.setMatrixAt(i, this.matrix.makeScale(0, 0, 0));
    }
  }

  emit(origin: THREE.Vector3, count: number, speed: number, floor: number, life: number, upward = 0.6): void {
    for (let n = 0; n < count; n++) {
      const particle = this.particles[this.next]!;
      this.next = (this.next + 1) % this.particles.length;
      const angle = Math.random() * Math.PI * 2;
      const horizontal = speed * (0.4 + Math.random() * 0.6);
      particle.alive = true;
      particle.position.copy(origin);
      particle.velocity.set(Math.cos(angle) * horizontal, speed * (upward + Math.random() * 0.5), Math.sin(angle) * horizontal);
      particle.spin.set(Math.random() * 20 - 10, Math.random() * 20 - 10, Math.random() * 20 - 10);
      particle.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      particle.life = life * (0.6 + Math.random() * 0.6);
      particle.age = 0;
      particle.floor = floor;
      particle.size = 0.6 + Math.random() * 0.8;
    }
  }

  update(seconds: number): void {
    this.particles.forEach((particle, index) => {
      if (!particle.alive) return;
      particle.age += seconds;
      if (particle.age >= particle.life) {
        particle.alive = false;
        this.mesh.setMatrixAt(index, this.matrix.makeScale(0, 0, 0));
        return;
      }
      particle.velocity.y -= this.gravity * seconds;
      particle.position.addScaledVector(particle.velocity, seconds);
      if (particle.position.y < particle.floor) {
        particle.position.y = particle.floor;
        particle.velocity.multiplyScalar(0.35);
        particle.velocity.y = Math.abs(particle.velocity.y) * 0.4;
        particle.spin.multiplyScalar(0.5);
      }
      particle.rotation.x += particle.spin.x * seconds;
      particle.rotation.y += particle.spin.y * seconds;
      particle.rotation.z += particle.spin.z * seconds;
      const fade = 1 - Math.max(0, (particle.age - particle.life * 0.7) / (particle.life * 0.3));
      this.quaternion.setFromEuler(particle.rotation);
      this.scale.setScalar(particle.size * fade);
      this.matrix.compose(particle.position, this.quaternion, this.scale);
      this.mesh.setMatrixAt(index, this.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Effects {
  readonly group = new THREE.Group();
  private chips: Burst;
  private sparks: Burst;

  constructor() {
    const chipGeometry = new THREE.BoxGeometry(0.9, 0.18, 0.5);
    const chipMaterial = new THREE.MeshStandardMaterial({ color: '#d8dce2', metalness: 1, roughness: 0.3, envMapIntensity: 2 });
    this.chips = new Burst(chipGeometry, chipMaterial, 600, 520);
    const sparkGeometry = new THREE.BoxGeometry(0.25, 0.25, 1.6);
    const sparkMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.7, 0.5), toneMapped: false });
    this.sparks = new Burst(sparkGeometry, sparkMaterial, 300, 300);
    this.group.add(this.chips.mesh, this.sparks.mesh);
  }

  chipsAt(origin: THREE.Vector3, count: number, floor: number): void {
    this.chips.emit(origin, count, 60, floor, 1.4);
  }

  sparksAt(origin: THREE.Vector3, count: number, floor: number): void {
    this.sparks.emit(origin, count, 140, floor, 0.45, 0.3);
  }

  update(seconds: number): void {
    this.chips.update(seconds);
    this.sparks.update(seconds);
  }
}
