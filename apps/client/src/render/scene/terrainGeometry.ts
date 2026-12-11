import {
  caveGloom,
  forestMask,
  fractalNoise2D,
  isInPlayableArea,
  lakeDistance,
  resolveCave,
  seaDistance,
  smoothstep,
  type HeightField,
  type Bounds2D,
  type MapDefinition,
  type WaterMap,
} from '@roe/shared';
import { BufferAttribute, Color, PlaneGeometry, Vector3, type BufferGeometry } from 'three';

/** Grid spacing in the border ring; mountains don't need playable-area detail. */
const BORDER_SPACING = 2;
/**
 * Number of extra grid rows on each side beyond the border ring. Their spacing
 * grows quadratically, so the terrain reaches FAR_EXTENT and fades into the fog
 * instead of ending at a visible edge.
 */
const FAR_ROWS = 20;
/** Half-size of the whole terrain mesh, well beyond the fog's far distance. */
const FAR_EXTENT = 700;

/*
 * Palette taken from the KayKit atlases (Medieval Hexagon grass, road and stone swatches),
 * a step darker than the Forest pack foliage so tree crowns stand out from the ground.
 */
const GRASS_DARK = new Color('#5a9236');
const GRASS_LIGHT = new Color('#76a842');
const GRASS_DRY = new Color('#a3ae55');
/** Under the forests: a darker, olive floor, so woods read as woods. */
const FOREST_FLOOR = new Color('#4c7a2f');
const DIRT = new Color('#8f7148');
const ROCK = new Color('#8d857c');
/** Sandy banks just above the water line, and muddy beds below it. */
const SAND = new Color('#d6bd8a');
const LAKE_BED = new Color('#5d6a45');
/**
 * The sea's beach: sand up to this far inland of the shoreline, fading out over the next
 * `SEA_SAND_FADE`, and only on ground this low above the water (cliffs stay green).
 */
const SEA_SAND = 2.5;
const SEA_SAND_FADE = 2;
const SEA_SAND_HEIGHT = 1.4;
/**
 * A cave's stone: the massif above it and the cliffs, and the floor, which `caveGloom` then
 * darkens (the ground there gets no daylight in the picture).
 */
const CAVE_ROCK = new Color('#7d746b');
const CAVE_FLOOR = new Color('#5b5148');
/** How dark the deepest part of the cave gets: the share of its color that is kept. */
const CAVE_DARKEST = 0.45;
/** No water: for colorizers of maps without any. */
const NO_WATER: Pick<WaterMap, 'lakes' | 'sea'> = { lakes: [], sea: null };
/** How much of the forest floor color the densest forest gets. */
const FOREST_FLOOR_STRENGTH = 0.8;
/** Bare dirt and steep rock fade in over this distance beyond the playable area. */
const BARE_SLOPE_FADE = 8;
/** The border ring is forest everywhere (its trees are dense), at least this much. */
const BORDER_FOREST = 0.6;

/**
 * Size of the faceted look's triangles (V.4), in world units: coarser than the mesh grid
 * (1 unit in the playable area), so facets read from the RTS camera.
 */
export const FACET_SIZE = 6;

const facetA = new Vector3();
const facetB = new Vector3();

/**
 * The normal of the coarse facet containing (x, z): the terrain is split into a
 * FACET_SIZE lattice of cells, each cut into two triangles, and the triangle's plane
 * through the heights at its corners gives the normal. Lighting only; the mesh, colors and
 * gameplay heights are unchanged.
 */
export function facetNormalAt(
  heights: HeightField,
  x: number,
  z: number,
  target: Vector3,
): Vector3 {
  const s = FACET_SIZE;
  const x0 = Math.floor(x / s) * s;
  const z0 = Math.floor(z / s) * s;
  const h = (cx: number, cz: number) => heights.getHeightAt(cx, cz);
  if (x - x0 + (z - z0) < s) {
    // Corners (x0, z0), (x0 + s, z0), (x0, z0 + s).
    const h00 = h(x0, z0);
    facetA.set(s, h(x0 + s, z0) - h00, 0);
    facetB.set(0, h(x0, z0 + s) - h00, s);
  } else {
    // Corners (x0 + s, z0 + s), (x0, z0 + s), (x0 + s, z0).
    const h11 = h(x0 + s, z0 + s);
    facetA.set(-s, h(x0, z0 + s) - h11, 0);
    facetB.set(0, h(x0 + s, z0) - h11, -s);
  }
  // b × a points up for both triangles (a along x, b along z, or both reversed).
  return target.crossVectors(facetB, facetA).normalize();
}

/**
 * Maps a grid row offset from the center to a world coordinate. Rows are 1 unit apart
 * in the playable area, BORDER_SPACING apart in the border ring, then grow
 * quadratically out to FAR_EXTENT.
 */
function createGridMapping(map: MapDefinition) {
  const playableRows = map.size / 2;
  const borderRows = map.border.width / BORDER_SPACING;
  const borderEnd = map.size / 2 + map.border.width;

  return {
    rowsPerSide: playableRows + borderRows + FAR_ROWS,
    toWorld(row: number): number {
      const n = Math.abs(row);
      let distance: number;
      if (n <= playableRows) {
        distance = n;
      } else if (n <= playableRows + borderRows) {
        distance = playableRows + (n - playableRows) * BORDER_SPACING;
      } else {
        const t = (n - playableRows - borderRows) / FAR_ROWS;
        distance = borderEnd + (FAR_EXTENT - borderEnd) * t * t;
      }
      return Math.sign(row) * distance;
    },
  };
}

/**
 * Builds the terrain mesh from the shared height field: playable area, border ring
 * and far surroundings, all in one seamless geometry with per-vertex colors.
 */
export type TerrainColorizer = (
  x: number,
  y: number,
  z: number,
  flatness: number,
  target: Color,
) => Color;

/**
 * Vertex color of the natural ground at a point: grass, dry hilltops, dirt and rock on the
 * border mountains, sandy banks and lake beds. The village gravel is drawn over it by the
 * terrain shader (see `villageGround`). `flatness` is the normal's Y component.
 */
export function createTerrainColorizer(
  map: MapDefinition,
  water: Pick<WaterMap, 'lakes' | 'sea'> = NO_WATER,
): TerrainColorizer {
  const { lakes, sea } = water;
  const { hillHeight } = map.terrain;
  const { mountainHeight } = map.border;
  const cave = resolveCave(map);

  return (x, y, z, flatness, color) => {
    // Grass in broad patches of two greens; grass tufts provide the fine detail.
    const patches = fractalNoise2D(map.seed + 101, x / 22, z / 22, 3);
    color.copy(GRASS_DARK).lerp(GRASS_LIGHT, smoothstep(0.38, 0.62, patches));
    const forest = isInPlayableArea(map, x, z)
      ? forestMask(map, x, z)
      : Math.max(BORDER_FOREST, forestMask(map, x, z));
    color.lerp(FOREST_FLOOR, forest * FOREST_FLOOR_STRENGTH);

    // Drier grass higher up; on the border mountains bare dirt on slopes, and rock on high
    // or steep sides. Inside the playable area slopes stay grass: many come from the ground
    // being levelled under buildings, and bare streaks there read as stray paths.
    const bare = smoothstep(0, BARE_SLOPE_FADE, Math.max(Math.abs(x), Math.abs(z)) - map.size / 2);
    // Narrow blends: KayKit ground is flat color areas with clear edges, not gradients.
    color.lerp(GRASS_DRY, smoothstep(0.6, 0.7, y / hillHeight) * 0.5);
    // Steepness changes slowly across a hill, so the window has to be very narrow to give
    // an edge rather than a smear.
    color.lerp(DIRT, smoothstep(0.875, 0.865, flatness) * 0.75 * bare);
    const rockiness = Math.max(
      smoothstep(0.66, 0.74, y / mountainHeight),
      smoothstep(0.72, 0.66, flatness) * bare,
    );
    color.lerp(ROCK, rockiness * 0.9);

    for (const lake of lakes) {
      const d = lakeDistance(lake, x, z);
      if (d > 1.6) continue;
      // Sand only in a narrow band along the shoreline, not on every low-lying field.
      const nearShore = 1 - smoothstep(1.03, 1.08, d);
      color.lerp(SAND, smoothstep(lake.level + 0.6, lake.level + 0.4, y) * nearShore * 0.85);
      color.lerp(LAKE_BED, smoothstep(lake.level - 0.1, lake.level - 0.8, y));
    }
    if (sea) {
      const inland = -seaDistance(sea, x, z);
      if (inland < SEA_SAND + SEA_SAND_FADE) {
        const nearShore = 1 - smoothstep(SEA_SAND, SEA_SAND + SEA_SAND_FADE, inland);
        const low = smoothstep(sea.level + SEA_SAND_HEIGHT, sea.level + SEA_SAND_HEIGHT - 0.4, y);
        color.lerp(SAND, nearShore * low * 0.85);
        color.lerp(LAKE_BED, smoothstep(sea.level - 0.1, sea.level - 0.8, y));
      }
    }
    if (cave) {
      // Bare stone over the mountain; on a ramp's walls only where the ground is steep.
      // Then the gloom, which fades out toward the way out.
      const gloom = caveGloom(cave, x, z);
      const inMassif = Math.hypot(x - cave.x, z - cave.z) <= cave.massifRadius;
      const stone = inMassif ? 0.9 : smoothstep(0.9, 0.6, flatness) * 0.9 * Math.min(1, gloom * 8);
      color.lerp(CAVE_ROCK, stone);
      color.lerp(CAVE_FLOOR, gloom * 0.7).multiplyScalar(1 - (1 - CAVE_DARKEST) * gloom);
    }
    return color;
  };
}

export function buildTerrainGeometry(
  map: MapDefinition,
  heights: HeightField,
  colorize: TerrainColorizer,
): PlaneGeometry {
  const grid = createGridMapping(map);
  const segments = 2 * grid.rowsPerSide;
  const geometry = new PlaneGeometry(1, 1, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = grid.toWorld(Math.round(positions.getX(i) * segments));
    const z = grid.toWorld(Math.round(positions.getZ(i) * segments));
    positions.setXYZ(i, x, heights.getHeightAt(x, z), z);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const normals = geometry.getAttribute('normal');
  const colors = new Float32Array(positions.count * 3);
  const color = new Color();
  for (let i = 0; i < positions.count; i++) {
    colorize(positions.getX(i), positions.getY(i), positions.getZ(i), normals.getY(i), color);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  // Prepare the adjacency used by region updates now, not during the first placement.
  getVertexFaces(geometry);

  const facets = new Float32Array(positions.count * 3);
  const facet = new Vector3();
  for (let i = 0; i < positions.count; i++) {
    facetNormalAt(heights, positions.getX(i), positions.getZ(i), facet).toArray(facets, i * 3);
  }
  geometry.setAttribute('aFacetNormal', new BufferAttribute(facets, 3));

  return geometry;
}

/** For each vertex, the triangles that use it (compressed rows: offsets + face ids). */
interface VertexFaces {
  offsets: Uint32Array;
  faces: Uint32Array;
}

const vertexFacesCache = new WeakMap<BufferGeometry, VertexFaces>();

/** Builds (once per geometry) the vertex → triangle adjacency of an indexed mesh. */
function getVertexFaces(geometry: BufferGeometry): VertexFaces {
  const cached = vertexFacesCache.get(geometry);
  if (cached) return cached;
  const index = geometry.getIndex();
  if (!index) throw new Error('Terrain geometry must be indexed');
  const vertexCount = geometry.getAttribute('position').count;
  const offsets = new Uint32Array(vertexCount + 1);
  for (let i = 0; i < index.count; i++) {
    const slot = index.getX(i) + 1;
    offsets[slot] = (offsets[slot] ?? 0) + 1;
  }
  for (let v = 0; v < vertexCount; v++) offsets[v + 1] = (offsets[v + 1] ?? 0) + (offsets[v] ?? 0);
  const faces = new Uint32Array(index.count);
  const fill = offsets.slice(0, vertexCount);
  for (let i = 0; i < index.count; i++) {
    const vertex = index.getX(i);
    const slot = fill[vertex] ?? 0;
    fill[vertex] = slot + 1;
    faces[slot] = Math.floor(i / 3);
  }
  const result = { offsets, faces };
  vertexFacesCache.set(geometry, result);
  return result;
}

const pA = new Vector3();
const pB = new Vector3();
const pC = new Vector3();
const cb = new Vector3();
const ab = new Vector3();
const sum = new Vector3();

/**
 * Recomputes normals for the given vertices only, with the same area-weighted face
 * normals as `BufferGeometry.computeVertexNormals`, so the result matches a full pass.
 */
function recomputeNormals(geometry: BufferGeometry, vertices: Iterable<number>): void {
  const index = geometry.getIndex();
  if (!index) return;
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const { offsets, faces } = getVertexFaces(geometry);
  for (const v of vertices) {
    sum.set(0, 0, 0);
    for (let k = offsets[v] ?? 0, end = offsets[v + 1] ?? 0; k < end; k++) {
      const face = faces[k] ?? 0;
      pA.fromBufferAttribute(positions, index.getX(face * 3));
      pB.fromBufferAttribute(positions, index.getX(face * 3 + 1));
      pC.fromBufferAttribute(positions, index.getX(face * 3 + 2));
      cb.subVectors(pC, pB);
      ab.subVectors(pA, pB);
      sum.add(cb.cross(ab));
    }
    sum.normalize();
    normals.setXYZ(v, sum.x, sum.y, sum.z);
  }
}

/** Uploads only the changed span of an attribute instead of the whole buffer. */
function markRangeDirty(attribute: BufferAttribute, first: number, last: number): void {
  attribute.addUpdateRange(first * attribute.itemSize, (last - first + 1) * attribute.itemSize);
  attribute.needsUpdate = true;
}

/**
 * Re-samples heights, normals and colors around a newly placed building instead of
 * rebuilding the mesh. Normals change for the re-sampled vertices and their direct
 * neighbours (they share triangles), so exactly those are recomputed and recolored.
 */
export function updateTerrainRegion(
  geometry: PlaneGeometry,
  heights: HeightField,
  bounds: Bounds2D,
  colorize: TerrainColorizer,
): void {
  const positions = geometry.getAttribute('position') as BufferAttribute;
  const index = geometry.getIndex();
  if (!index) return;

  const touched: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) continue;
    positions.setY(i, heights.getHeightAt(x, z));
    touched.push(i);
  }
  if (touched.length === 0) return;

  // Every vertex sharing a triangle with a moved vertex gets a new normal.
  const { offsets, faces } = getVertexFaces(geometry);
  const affected = new Set<number>();
  for (const v of touched) {
    for (let k = offsets[v] ?? 0, end = offsets[v + 1] ?? 0; k < end; k++) {
      const face = faces[k] ?? 0;
      for (let corner = 0; corner < 3; corner++) affected.add(index.getX(face * 3 + corner));
    }
  }
  recomputeNormals(geometry, affected);

  const normals = geometry.getAttribute('normal') as BufferAttribute;
  const colors = geometry.getAttribute('color') as BufferAttribute;
  const color = new Color();
  let first = Infinity;
  let last = -Infinity;
  for (const i of affected) {
    colorize(positions.getX(i), positions.getY(i), positions.getZ(i), normals.getY(i), color);
    colors.setXYZ(i, color.r, color.g, color.b);
    first = Math.min(first, i);
    last = Math.max(last, i);
  }
  for (const attribute of [positions, normals, colors]) markRangeDirty(attribute, first, last);

  // Facets whose corners moved: every vertex within one facet of the changed area.
  const facets = geometry.getAttribute('aFacetNormal') as BufferAttribute | undefined;
  if (!facets) return;
  const facet = new Vector3();
  let firstFacet = Infinity;
  let lastFacet = -Infinity;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    if (
      x < bounds.minX - FACET_SIZE ||
      x > bounds.maxX + FACET_SIZE ||
      z < bounds.minZ - FACET_SIZE ||
      z > bounds.maxZ + FACET_SIZE
    ) {
      continue;
    }
    facetNormalAt(heights, x, z, facet);
    facets.setXYZ(i, facet.x, facet.y, facet.z);
    firstFacet = Math.min(firstFacet, i);
    lastFacet = Math.max(lastFacet, i);
  }
  if (firstFacet <= lastFacet) markRangeDirty(facets, firstFacet, lastFacet);
}
