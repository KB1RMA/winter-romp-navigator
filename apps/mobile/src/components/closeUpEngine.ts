import { CLOSE_UP_NUMBERS, closeUpBytes, type CloseUpPack } from '@romp/shared';
import {
  type CustomLayerInterface,
  type Map,
  MercatorCoordinate,
} from 'maplibre-gl';
import { toBytes } from '@/model/base64';
import { CLOSE_UP_ZOOM } from '@/model/mapLayers';

/** The drone close-up as the 3D engine draws it, on the web map and in the app. See docs/web.md. */

/** The picture of the clearing from above. */
export type Picture = Pick<CloseUpPack, 'corners'> & {
  /** Its address. */
  picture: string;
};

/** The trucks and cabin, ready for the graphics card. */
export type Shapes = Pick<CloseUpPack, 'origin' | 'vertices' | 'indices'> & {
  shapes: ArrayBuffer;
  colors: ImageBitmap;
};

const PICTURE = 'close-up';
const SHAPES = 'close-up-shapes';

/** Unpacks the shapes. `colorSize` shrinks their colors to that many dots a side, for devices with less memory. */
export const openShapes = async (
  {
    origin,
    vertices,
    indices,
    shapes: packed,
    colors,
  }: Omit<CloseUpPack, 'picture'>,
  colorSize?: number,
): Promise<Shapes> => {
  const shapes = toBytes(packed).buffer;
  if (shapes.byteLength !== closeUpBytes({ vertices, indices }))
    throw new Error('The shapes are not as long as the close-up says');

  return {
    origin,
    vertices,
    indices,
    shapes,
    colors: await createImageBitmap(
      new Blob([toBytes(colors)], { type: 'image/webp' }),
      {
        imageOrientation: 'flipY',
        ...(colorSize === undefined
          ? {}
          : {
              resizeWidth: colorSize,
              resizeHeight: colorSize,
              resizeQuality: 'high',
            }),
      },
    ),
  };
};

// Only the ground is stretched like the hills. What stands on it keeps its real height.
const vertexShader = `#version 300 es
uniform mat4 u_matrix;
uniform float u_meter;
uniform float u_hills;
layout(location = 0) in vec2 a_place;
layout(location = 1) in vec2 a_heights;
layout(location = 2) in vec2 a_color;
out vec2 v_color;
void main() {
  float up = a_heights.x * u_hills + a_heights.y;
  gl_Position = u_matrix * vec4(a_place * 1e-6, up * u_meter, 1.0);
  v_color = a_color;
}`;

const fragmentShader = `#version 300 es
precision highp float;
uniform sampler2D u_colors;
uniform float u_bright;
in vec2 v_color;
out vec4 color;
void main() {
  color = vec4(texture(u_colors, v_color).rgb * u_bright, 1.0);
}`;

const compile = (gl: WebGL2RenderingContext) => {
  const program = gl.createProgram();

  const shaders = [
    [gl.VERTEX_SHADER, vertexShader] as const,
    [gl.FRAGMENT_SHADER, fragmentShader] as const,
  ].flatMap(([type, source]) => {
    const shader = gl.createShader(type);
    if (!shader) return [];
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);

    return [shader];
  });

  gl.linkProgram(program);
  shaders.forEach((shader) => {
    gl.deleteShader(shader);
  });
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'No shapes');

  return program;
};

const upload = (
  gl: WebGL2RenderingContext,
  { shapes, vertices, indices, colors }: Shapes,
) => {
  const program = compile(gl);
  const array = gl.createVertexArray();
  const points = gl.createBuffer();
  const corners = gl.createBuffer();
  const texture = gl.createTexture();
  const stride = CLOSE_UP_NUMBERS * Float32Array.BYTES_PER_ELEMENT;

  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, points);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array(shapes, 0, vertices * CLOSE_UP_NUMBERS),
    gl.STATIC_DRAW,
  );
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners);
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint16Array(shapes, vertices * stride, indices),
    gl.STATIC_DRAW,
  );
  [0, 1, 2].forEach((place) => {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, 2, gl.FLOAT, false, stride, place * 8);
  });
  gl.bindVertexArray(null);

  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, colors);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );

  return {
    program,
    array,
    texture,
    matrix: gl.getUniformLocation(program, 'u_matrix'),
    meter: gl.getUniformLocation(program, 'u_meter'),
    hills: gl.getUniformLocation(program, 'u_hills'),
    bright: gl.getUniformLocation(program, 'u_bright'),
    remove: () => {
      gl.deleteProgram(program);
      gl.deleteVertexArray(array);
      gl.deleteBuffer(points);
      gl.deleteBuffer(corners);
      gl.deleteTexture(texture);
    },
  };
};

/** Moves the matrix to the shapes' own origin. Done here because the graphics card's numbers are too coarse for it. */
const from = (matrix: ArrayLike<number>, { x, y }: MercatorCoordinate) => {
  const at = (index: number) => matrix[index] ?? 0;

  return Float32Array.from({ length: 16 }, (_, index) =>
    index < 12 ? at(index) : at(index - 12) * x + at(index - 8) * y + at(index),
  );
};

const shapesLayer = (
  closeUp: Shapes,
  hillScale: number,
  bright: number,
): CustomLayerInterface => {
  const origin = MercatorCoordinate.fromLngLat(closeUp.origin);
  const held: { drawing: ReturnType<typeof upload> | null } = { drawing: null };

  return {
    id: SHAPES,
    type: 'custom',
    renderingMode: '3d',
    onAdd: (_map, gl) => {
      held.drawing = upload(gl, closeUp);
    },
    onRemove: () => {
      held.drawing?.remove();
      held.drawing = null;
    },
    render: (gl, { defaultProjectionData }) => {
      const { drawing } = held;
      if (!drawing) return;
      gl.useProgram(drawing.program);
      gl.bindVertexArray(drawing.array);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, drawing.texture);
      gl.uniformMatrix4fv(
        drawing.matrix,
        false,
        from(defaultProjectionData.mainMatrix, origin),
      );
      gl.uniform1f(drawing.meter, origin.meterInMercatorCoordinateUnits());
      gl.uniform1f(drawing.hills, hillScale);
      gl.uniform1f(drawing.bright, bright);
      gl.disable(gl.CULL_FACE);
      gl.drawElements(gl.TRIANGLES, closeUp.indices, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
    },
  };
};

/**
 * Adds now, and again whenever the map has rebuilt its style, which it does after the device takes the graphics away.
 * The map brings back its own layers then, but not the shapes.
 */
const whileStyled = (map: Map, add: () => void) => {
  if (map.getLayer('contours')) add();
  const styled = map.on('style.load', add);

  return () => {
    styled.unsubscribe();
  };
};

/** Removes what a lost graphics context may have left out or brought back. */
const takeAway = (map: Map, id: string) => {
  if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(id)) map.removeSource(id);
};

/**
 * Lets the camera go closer. Apart from the picture, which is laid again when its brightness changes: lowering the limit
 * even for a moment moves the camera back. Returns how to undo it.
 */
export const allowCloser = (map: Map) => {
  const closest = map.getMaxZoom();
  map.setMaxZoom(CLOSE_UP_ZOOM);

  return () => {
    map.setMaxZoom(closest);
  };
};

/** Lays the picture over the aerial photo and under the trails. Returns how to take it away. */
export const addPicture = (
  map: Map,
  { corners, picture }: Picture,
  bright: number,
) => {
  const add = () => {
    takeAway(map, PICTURE);
    map.addSource(PICTURE, {
      type: 'image',
      url: picture,
      coordinates: corners,
    });
    map.addLayer(
      {
        id: PICTURE,
        type: 'raster',
        source: PICTURE,
        paint: { 'raster-fade-duration': 0, 'raster-brightness-max': bright },
      },
      'contours',
    );
  };

  const remove = whileStyled(map, add);

  return () => {
    remove();
    takeAway(map, PICTURE);
  };
};

/** Stands the trucks and cabin on the hills, over the trails' lines and under every label. Returns how to take them away. */
export const addShapes = (
  map: Map,
  closeUp: Shapes,
  { hillScale, bright }: { hillScale: number; bright: number },
) => {
  const remove = whileStyled(map, () => {
    takeAway(map, SHAPES);
    map.addLayer(
      shapesLayer(closeUp, hillScale, bright),
      map.getStyle().layers.find(({ type }) => type === 'symbol')?.id,
    );
  });

  return () => {
    remove();
    takeAway(map, SHAPES);
  };
};
