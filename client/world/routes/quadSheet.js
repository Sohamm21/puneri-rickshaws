import * as THREE from 'three';

// Collects many flat pieces in one geometry, which is much faster than merging as many geometries. Every
// corner is an [x, y, z], and can have values for one more attribute with `size` numbers per corner.
export function createQuadSheet(name = null, size = 0) {
  const positions = [];
  const values = [];

  return {
    // Adds a flat piece with an outline of [x, z] at the height `y`. `extra` are the values of all corners.
    addOutline(outline, y, extra = []) {
      const corners = outline.map(([x, z]) => new THREE.Vector2(x, z));
      for (const i of THREE.ShapeUtils.triangulateShape(corners, []).flat()) {
        positions.push(outline[i][0], y, outline[i][1]);
        if (name) values.push(...extra);
      }
    },

    // Adds a piece between two edges of two corners each. `extra` are the values of its four corners.
    add([a, b], [c, d], extra = []) {
      for (const i of [0, 2, 1, 2, 3, 1]) {
        positions.push(...[a, b, c, d][i]);
        if (name) values.push(...extra[i]);
      }
    },

    // Everything that was added, as a list of one geometry, or of none if it is empty.
    finish() {
      if (positions.length === 0) return [];
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      if (name) {
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
      }
      geometry.computeVertexNormals();
      return [geometry];
    }
  };
}
