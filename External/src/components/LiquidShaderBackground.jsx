/**
 * GPU Stable Fluids WebGL Simulation
 *
 * Adapted from WebGL-Fluid-Simulation (https://github.com/PavelDoGreat/WebGL-Fluid-Simulation)
 * MIT License
 *
 * Copyright (c) 2017 Pavel Dobryakov
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import React, { useEffect, useRef, useState } from 'react';

// --- Tunable Stable Fluids Simulation Settings ---
const SPLAT_RADIUS = 0.0032;
const DARK_SPLAT_RADIUS = 0.0022;
const SPLAT_FORCE = 5200;
const CURL = 24;
const VELOCITY_DISSIPATION = 0.982;
const DYE_DISSIPATION = 0.988;
const DARK_DYE_DISSIPATION = 0.962;

const SIM_RESOLUTION = 128;
const DYE_RESOLUTION = 512;
const PRESSURE_ITERATIONS = 18;

const BASE_VERTEX_SHADER = `
  precision highp float;
  attribute vec2 aPosition;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform vec2 texelSize;

  void main() {
    vUv = aPosition * 0.5 + 0.5;
    vL = vUv - vec2(texelSize.x, 0.0);
    vR = vUv + vec2(texelSize.x, 0.0);
    vT = vUv + vec2(0.0, texelSize.y);
    vB = vUv - vec2(0.0, texelSize.y);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const SPLAT_SHADER = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform sampler2D uTarget;
  uniform float aspectRatio;
  uniform vec3 color;
  uniform vec2 point;
  uniform float radius;

  void main() {
    vec2 p = vUv - point.xy;
    p.x *= aspectRatio;
    vec3 splat = exp(-dot(p, p) / radius) * color;
    vec3 base = texture2D(uTarget, vUv).xyz;
    gl_FragColor = vec4(base + splat, 1.0);
  }
`;

const ADVECTION_SHADER = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uSource;
  uniform vec2 texelSize;
  uniform vec2 dyeTexelSize;
  uniform float dt;
  uniform float dissipation;

  vec4 bilerp(sampler2D sam, vec2 uv, vec2 tsize) {
    vec2 st = uv / tsize - 0.5;
    vec2 iuv = floor(st);
    vec2 fuv = fract(st);
    vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
    vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
    vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
    vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
    return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
  }

  void main() {
    #ifdef MANUAL_FILTERING
      vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
      vec4 result = bilerp(uSource, coord, dyeTexelSize);
    #else
      vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
      vec4 result = texture2D(uSource, coord);
    #endif
    float decay = pow(dissipation, dt * 60.0);
    gl_FragColor = result * decay;
  }
`;

const DIVERGENCE_SHADER = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uVelocity;

  void main() {
    float L = texture2D(uVelocity, vL).x;
    float R = texture2D(uVelocity, vR).x;
    float T = texture2D(uVelocity, vT).y;
    float B = texture2D(uVelocity, vB).y;

    vec2 C = texture2D(uVelocity, vUv).xy;
    if (vL.x < 0.0) L = -C.x;
    if (vR.x > 1.0) R = -C.x;
    if (vT.y > 1.0) T = -C.y;
    if (vB.y < 0.0) B = -C.y;

    float div = 0.5 * (R - L + T - B);
    gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
  }
`;

const CURL_SHADER = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uVelocity;

  void main() {
    float L = texture2D(uVelocity, vL).y;
    float R = texture2D(uVelocity, vR).y;
    float T = texture2D(uVelocity, vT).x;
    float B = texture2D(uVelocity, vB).x;
    float vorticity = R - L - T + B;
    gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
  }
`;

const VORTICITY_SHADER = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform sampler2D uVelocity;
  uniform sampler2D uCurl;
  uniform float curl;
  uniform float dt;

  void main() {
    float L = texture2D(uCurl, vL).x;
    float R = texture2D(uCurl, vR).x;
    float T = texture2D(uCurl, vT).x;
    float B = texture2D(uCurl, vB).x;
    float C = texture2D(uCurl, vUv).x;

    vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
    force /= length(force) + 0.0001;
    force *= curl * C;
    force.y *= -1.0;

    vec2 velocity = texture2D(uVelocity, vUv).xy;
    velocity += force * dt;
    velocity = min(max(velocity, -1000.0), 1000.0);
    gl_FragColor = vec4(velocity, 0.0, 1.0);
  }
`;

const PRESSURE_SHADER = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uPressure;
  uniform sampler2D uDivergence;

  void main() {
    float L = texture2D(uPressure, vL).x;
    float R = texture2D(uPressure, vR).x;
    float T = texture2D(uPressure, vT).x;
    float B = texture2D(uPressure, vB).x;
    float divergence = texture2D(uDivergence, vUv).x;
    float pressure = (L + R + B + T - divergence) * 0.25;
    gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
  }
`;

const GRADIENT_SUBTRACT_SHADER = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uPressure;
  uniform sampler2D uVelocity;

  void main() {
    float L = texture2D(uPressure, vL).x;
    float R = texture2D(uPressure, vR).x;
    float T = texture2D(uPressure, vT).x;
    float B = texture2D(uPressure, vB).x;
    vec2 velocity = texture2D(uVelocity, vUv).xy;
    velocity.xy -= vec2(R - L, T - B);
    gl_FragColor = vec4(velocity, 0.0, 1.0);
  }
`;

const CLEAR_SHADER = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  uniform sampler2D uTexture;
  uniform float value;

  void main() {
    gl_FragColor = value * texture2D(uTexture, vUv);
  }
`;

// Composites the off-white/dark canvas base with Peach Glow smoke:
// Primary #FFB38A (soft peach) and Secondary #FFD6A5 (light amber)
const DISPLAY_SHADER = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform sampler2D uDye;
  uniform sampler2D uVelocity;
  uniform float uTime;
  uniform float uDark;

  float ign(vec2 fragCoord) {
    vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
    return fract(magic.z * fract(dot(fragCoord, magic.xy)));
  }

  void main() {
    vec3 dye = max(texture2D(uDye, vUv).rgb, vec3(0.0));
    vec2 vel = texture2D(uVelocity, vUv).xy;

    // Gentle ambient blue-lavender smoke (#c9d8f2 to #d9cff0), never black
    float drift = 0.5 + 0.5 * sin(vUv.x * 2.1 + vUv.y * 1.4 + uTime * 0.12 + vel.x * 0.015);
    float drift2 = 0.5 + 0.5 * cos(vUv.y * 2.4 - vUv.x * 1.3 - uTime * 0.09 + vel.y * 0.015);
    float blend = clamp(drift * 0.55 + drift2 * 0.45, 0.0, 1.0);

    // Subtle fluid smoke anchored to #F5F5F4 (light) and #080A16 (dark)
    vec3 lightBase = mix(vec3(0.935, 0.940, 0.945), vec3(0.965, 0.965, 0.960), blend);
    vec3 cPeach    = vec3(1.0000, 0.7020, 0.5412); // #FFB38A (soft peach)
    vec3 cAmber    = vec3(1.0000, 0.8392, 0.6471); // #FFD6A5 (light amber)
    vec3 cPeachMid = mix(cPeach, cAmber, 0.5);

    float dyeStrength = clamp(length(dye) * 0.9, 0.0, 1.0);
    float wSum = dye.r + dye.g + dye.b + 0.0001;
    vec3 normW = dye / wSum;

    vec3 iridLight = normW.r * cPeach + normW.g * cAmber + normW.b * cPeachMid;
    vec3 lightCol = mix(lightBase, iridLight, smoothstep(0.0, 0.95, dyeStrength) * 0.22);

    vec3 darkBase = mix(vec3(0.0314, 0.0392, 0.0863), vec3(0.0510, 0.0588, 0.1255), blend);
    vec3 cDarkOrange    = vec3(0.7200, 0.2500, 0.0700); // Deep burnt orange
    vec3 cDarkAmber     = vec3(0.6200, 0.2900, 0.1100); // Muted terracotta amber
    vec3 cDarkOrangeMid = mix(cDarkOrange, cDarkAmber, 0.5);
    vec3 iridDark = normW.r * (cDarkOrange * 0.09) + normW.g * (cDarkAmber * 0.09) + normW.b * (cDarkOrangeMid * 0.08);
    vec3 darkCol = mix(darkBase, darkBase + iridDark, smoothstep(0.0, 0.95, dyeStrength));

    vec3 color = mix(lightCol, darkCol, uDark);

    // Light IGN dithering to eliminate banding
    color += (ign(gl_FragCoord.xy) - 0.5) * (1.2 / 255.0);

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

function compileShader(gl, type, source, keywords) {
  let prefix = '';
  if (keywords) {
    for (let i = 0; i < keywords.length; i++) {
      prefix += `#define ${keywords[i]}\n`;
    }
  }
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, prefix + source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('[LiquidShaderBackground] Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl, vertexShader, fragmentShader) {
  if (!vertexShader || !fragmentShader) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  // Ensure aPosition is always bound to attribute location 0
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('[LiquidShaderBackground] Program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) {
      uniforms[info.name] = gl.getUniformLocation(program, info.name);
    }
  }
  return { program, uniforms };
}

function getWebGLContext(canvas) {
  const params = {
    alpha: false,
    depth: false,
    stencil: false,
    antialias: false,
    powerPreference: 'low-power',
  };

  let gl = canvas.getContext('webgl2', params);
  const isWebGL2 = Boolean(gl);
  if (!gl) {
    gl = canvas.getContext('webgl', params) || canvas.getContext('experimental-webgl', params);
  }
  if (!gl) {
    console.warn('[LiquidShaderBackground] WebGL unavailable; using CSS gradient fallback.');
    return null;
  }

  let halfFloatTexType;
  let supportLinearFiltering;
  if (isWebGL2) {
    gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('EXT_color_buffer_half_float');
    supportLinearFiltering = true;
    halfFloatTexType = gl.HALF_FLOAT;
  } else {
    const halfFloat = gl.getExtension('OES_texture_half_float');
    supportLinearFiltering = Boolean(gl.getExtension('OES_texture_half_float_linear'));
    halfFloatTexType = halfFloat ? halfFloat.HALF_FLOAT_OES : null;
  }

  if (!halfFloatTexType) {
    console.warn('[LiquidShaderBackground] Half-float textures unsupported; using CSS gradient fallback.');
    return null;
  }

  const getSupportedFormat = (internalFormat, format, type) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
    return status === gl.FRAMEBUFFER_COMPLETE ? { internalFormat, format } : null;
  };

  let formatRGBA;
  let formatRG;
  let formatR;

  if (isWebGL2) {
    formatRGBA = getSupportedFormat(gl.RGBA16F, gl.RGBA, halfFloatTexType);
    formatRG = getSupportedFormat(gl.RG16F, gl.RG, halfFloatTexType) || formatRGBA;
    formatR = getSupportedFormat(gl.R16F, gl.RED, halfFloatTexType) || formatRG;
  } else {
    formatRGBA = getSupportedFormat(gl.RGBA, gl.RGBA, halfFloatTexType);
    formatRG = formatRGBA;
    formatR = formatRGBA;
  }

  if (!formatRGBA) {
    console.warn('[LiquidShaderBackground] Half-float FBOs unsupported; using CSS gradient fallback.');
    return null;
  }

  return {
    gl,
    ext: {
      formatRGBA,
      formatRG,
      formatR,
      halfFloatTexType,
      supportLinearFiltering,
    },
  };
}

/**
 * Full-viewport GPU Stable Fluids WebGL background behind all External page content.
 * StrictMode-safe: unconditionally initializes framebuffers on mount, uses ResizeObserver,
 * reads getBoundingClientRect() per pointer event, and draws the light base on frame 0.
 */
export function LiquidShaderBackground() {
  const canvasRef = useRef(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = getWebGLContext(canvas);
    if (!ctx) {
      setFallbackMode(true);
      return undefined;
    }

    const { gl, ext } = ctx;
    const filtering = ext.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

    const baseVS = compileShader(gl, gl.VERTEX_SHADER, BASE_VERTEX_SHADER);
    const splatFS = compileShader(gl, gl.FRAGMENT_SHADER, SPLAT_SHADER);
    const advectionFS = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      ADVECTION_SHADER,
      ext.supportLinearFiltering ? null : ['MANUAL_FILTERING']
    );
    const divergenceFS = compileShader(gl, gl.FRAGMENT_SHADER, DIVERGENCE_SHADER);
    const curlFS = compileShader(gl, gl.FRAGMENT_SHADER, CURL_SHADER);
    const vorticityFS = compileShader(gl, gl.FRAGMENT_SHADER, VORTICITY_SHADER);
    const pressureFS = compileShader(gl, gl.FRAGMENT_SHADER, PRESSURE_SHADER);
    const gradSubFS = compileShader(gl, gl.FRAGMENT_SHADER, GRADIENT_SUBTRACT_SHADER);
    const clearFS = compileShader(gl, gl.FRAGMENT_SHADER, CLEAR_SHADER);
    const displayFS = compileShader(gl, gl.FRAGMENT_SHADER, DISPLAY_SHADER);

    const splatProg = createProgram(gl, baseVS, splatFS);
    const advectionProg = createProgram(gl, baseVS, advectionFS);
    const divergenceProg = createProgram(gl, baseVS, divergenceFS);
    const curlProg = createProgram(gl, baseVS, curlFS);
    const vorticityProg = createProgram(gl, baseVS, vorticityFS);
    const pressureProg = createProgram(gl, baseVS, pressureFS);
    const gradSubProg = createProgram(gl, baseVS, gradSubFS);
    const clearProg = createProgram(gl, baseVS, clearFS);
    const displayProg = createProgram(gl, baseVS, displayFS);

    const shaders = [baseVS, splatFS, advectionFS, divergenceFS, curlFS, vorticityFS, pressureFS, gradSubFS, clearFS, displayFS];
    const programs = [splatProg, advectionProg, divergenceProg, curlProg, vorticityProg, pressureProg, gradSubProg, clearProg, displayProg];

    if (programs.some((p) => !p)) {
      console.error('[LiquidShaderBackground] One or more shader programs failed; using CSS fallback.');
      shaders.forEach((s) => s && gl.deleteShader(s));
      programs.forEach((p) => p && gl.deleteProgram(p.program));
      setFallbackMode(true);
      return undefined;
    }

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    const blit = (target) => {
      if (target == null) {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      } else {
        gl.viewport(0, 0, target.width, target.height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      }
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    };

    const createFBO = (w, h, internalFormat, format, type, param) => {
      gl.activeTexture(gl.TEXTURE0);
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      return {
        texture,
        fbo,
        width: w,
        height: h,
        texelSizeX: 1.0 / w,
        texelSizeY: 1.0 / h,
        attach(id) {
          gl.activeTexture(gl.TEXTURE0 + id);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          return id;
        },
        destroy() {
          gl.deleteFramebuffer(fbo);
          gl.deleteTexture(texture);
        },
      };
    };

    const createDoubleFBO = (w, h, internalFormat, format, type, param) => {
      let fbo1 = createFBO(w, h, internalFormat, format, type, param);
      let fbo2 = createFBO(w, h, internalFormat, format, type, param);
      return {
        width: w,
        height: h,
        texelSizeX: fbo1.texelSizeX,
        texelSizeY: fbo1.texelSizeY,
        get read() { return fbo1; },
        set read(v) { fbo1 = v; },
        get write() { return fbo2; },
        set write(v) { fbo2 = v; },
        swap() {
          const temp = fbo1;
          fbo1 = fbo2;
          fbo2 = temp;
        },
        destroy() {
          fbo1.destroy();
          fbo2.destroy();
        },
      };
    };

    const getResolution = (resolution) => {
      let aspectRatio = gl.drawingBufferWidth / Math.max(gl.drawingBufferHeight, 1);
      if (aspectRatio < 1) aspectRatio = 1.0 / aspectRatio;
      const min = Math.round(resolution);
      const max = Math.round(resolution * aspectRatio);
      return gl.drawingBufferWidth > gl.drawingBufferHeight
        ? { width: max, height: min }
        : { width: min, height: max };
    };

    let dye = null;
    let velocity = null;
    let divergence = null;
    let curlFBO = null;
    let pressure = null;

    const destroyFramebuffers = () => {
      dye?.destroy();
      velocity?.destroy();
      divergence?.destroy();
      curlFBO?.destroy();
      pressure?.destroy();
      dye = null;
      velocity = null;
      divergence = null;
      curlFBO = null;
      pressure = null;
    };

    const initFramebuffers = () => {
      destroyFramebuffers();
      const simRes = getResolution(SIM_RESOLUTION);
      const dyeRes = getResolution(DYE_RESOLUTION);
      const texType = ext.halfFloatTexType;
      const rgba = ext.formatRGBA;
      const rg = ext.formatRG;
      const r = ext.formatR;

      dye = createDoubleFBO(dyeRes.width, dyeRes.height, rgba.internalFormat, rgba.format, texType, filtering);
      velocity = createDoubleFBO(simRes.width, simRes.height, rg.internalFormat, rg.format, texType, filtering);
      divergence = createFBO(simRes.width, simRes.height, r.internalFormat, r.format, texType, gl.NEAREST);
      curlFBO = createFBO(simRes.width, simRes.height, r.internalFormat, r.format, texType, gl.NEAREST);
      pressure = createDoubleFBO(simRes.width, simRes.height, r.internalFormat, r.format, texType, gl.NEAREST);
    };

    const syncCanvasSize = (forceInit = false) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cssW = canvas.clientWidth || window.innerWidth || 1;
      const cssH = canvas.clientHeight || window.innerHeight || 1;
      const width = Math.max(1, Math.floor(cssW * dpr));
      const height = Math.max(1, Math.floor(cssH * dpr));
      const changed = canvas.width !== width || canvas.height !== height;
      if (changed) {
        canvas.width = width;
        canvas.height = height;
      }
      if (changed || forceInit || !dye || !velocity) {
        initFramebuffers();
      }
    };

    const splat = (x, y, dx, dy, color) => {
      if (!velocity || !dye) return;
      const aspect = canvas.width / Math.max(canvas.height, 1);
      const isDarkMode = darkTarget > 0.5;
      const radius = isDarkMode ? DARK_SPLAT_RADIUS : SPLAT_RADIUS;

      gl.useProgram(splatProg.program);
      gl.uniform1i(splatProg.uniforms.uTarget, velocity.read.attach(0));
      gl.uniform1f(splatProg.uniforms.aspectRatio, aspect);
      gl.uniform2f(splatProg.uniforms.point, x, y);
      gl.uniform3f(splatProg.uniforms.color, dx, dy, 0.0);
      gl.uniform1f(splatProg.uniforms.radius, radius);
      blit(velocity.write);
      velocity.swap();

      gl.uniform1i(splatProg.uniforms.uTarget, dye.read.attach(0));
      gl.uniform3f(splatProg.uniforms.color, color.r, color.g, color.b);
      blit(dye.write);
      dye.swap();
    };

    const getIridescentDye = (phase) => {
      const wPeach = 0.5 + 0.5 * Math.sin(phase);
      const wAmber = 0.5 + 0.5 * Math.sin(phase + 2.094);
      const wMid = 0.5 + 0.5 * Math.sin(phase + 4.188);
      const isDarkMode = darkTarget > 0.5;
      const primaryScale = isDarkMode ? 0.48 : 0.65;
      const midScale = isDarkMode ? 0.40 : 0.55;
      return {
        r: wPeach * primaryScale,
        g: wAmber * primaryScale,
        b: wMid * midScale,
      };
    };

    const mediaQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reducedMotion = Boolean(mediaQuery?.matches);

    const pointer = {
      x: 0.5,
      y: 0.5,
      prevX: 0.5,
      prevY: 0.5,
      moved: false,
      seen: false,
      phase: 0,
    };

    let darkTarget = document.documentElement.getAttribute('data-theme') === 'dark' ? 1 : 0;
    let darkCurrent = darkTarget;

    const getNormalizedCoords = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(rect.width, 1);
      const h = Math.max(rect.height, 1);
      return {
        x: (clientX - rect.left) / w,
        y: 1.0 - (clientY - rect.top) / h,
      };
    };

    const handleMove = (clientX, clientY) => {
      if (reducedMotion) return;
      const pt = getNormalizedCoords(clientX, clientY);
      if (!pointer.seen) {
        pointer.prevX = pt.x;
        pointer.prevY = pt.y;
        pointer.seen = true;
      }
      pointer.x = pt.x;
      pointer.y = pt.y;
      pointer.moved = true;
    };

    const onPointerMove = (e) => handleMove(e.clientX, e.clientY);
    const onTouchStart = (e) => {
      if (e.touches && e.touches[0]) {
        const pt = getNormalizedCoords(e.touches[0].clientX, e.touches[0].clientY);
        pointer.prevX = pt.x;
        pointer.prevY = pt.y;
        pointer.x = pt.x;
        pointer.y = pt.y;
        pointer.seen = true;
      }
    };
    const onTouchMove = (e) => {
      if (e.touches && e.touches[0]) {
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    let elapsed = 0;
    let lastFrameTime = performance.now();
    let rafId = 0;
    let destroyed = false;

    const stepSimulation = (dt) => {
      if (!velocity || !dye) return;
      gl.disable(gl.BLEND);

      // 1. Curl
      gl.useProgram(curlProg.program);
      gl.uniform2f(curlProg.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(curlProg.uniforms.uVelocity, velocity.read.attach(0));
      blit(curlFBO);

      // 2. Vorticity confinement
      gl.useProgram(vorticityProg.program);
      gl.uniform2f(vorticityProg.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(vorticityProg.uniforms.uVelocity, velocity.read.attach(0));
      gl.uniform1i(vorticityProg.uniforms.uCurl, curlFBO.attach(1));
      gl.uniform1f(vorticityProg.uniforms.curl, CURL);
      gl.uniform1f(vorticityProg.uniforms.dt, dt);
      blit(velocity.write);
      velocity.swap();

      // 3. Divergence
      gl.useProgram(divergenceProg.program);
      gl.uniform2f(divergenceProg.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(divergenceProg.uniforms.uVelocity, velocity.read.attach(0));
      blit(divergence);

      // 4. Pressure clear & Jacobi iterations
      gl.useProgram(clearProg.program);
      gl.uniform1i(clearProg.uniforms.uTexture, pressure.read.attach(0));
      gl.uniform1f(clearProg.uniforms.value, 0.8);
      blit(pressure.write);
      pressure.swap();

      gl.useProgram(pressureProg.program);
      gl.uniform2f(pressureProg.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(pressureProg.uniforms.uDivergence, divergence.attach(0));
      for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
        gl.uniform1i(pressureProg.uniforms.uPressure, pressure.read.attach(1));
        blit(pressure.write);
        pressure.swap();
      }

      // 5. Gradient subtract
      gl.useProgram(gradSubProg.program);
      gl.uniform2f(gradSubProg.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      gl.uniform1i(gradSubProg.uniforms.uPressure, pressure.read.attach(0));
      gl.uniform1i(gradSubProg.uniforms.uVelocity, velocity.read.attach(1));
      blit(velocity.write);
      velocity.swap();

      // 6. Advect velocity
      gl.useProgram(advectionProg.program);
      gl.uniform2f(advectionProg.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      if (!ext.supportLinearFiltering) {
        gl.uniform2f(advectionProg.uniforms.dyeTexelSize, velocity.texelSizeX, velocity.texelSizeY);
      }
      const velId = velocity.read.attach(0);
      gl.uniform1i(advectionProg.uniforms.uVelocity, velId);
      gl.uniform1i(advectionProg.uniforms.uSource, velId);
      gl.uniform1f(advectionProg.uniforms.dt, dt);
      gl.uniform1f(advectionProg.uniforms.dissipation, VELOCITY_DISSIPATION);
      blit(velocity.write);
      velocity.swap();

      // 7. Advect dye
      if (!ext.supportLinearFiltering) {
        gl.uniform2f(advectionProg.uniforms.dyeTexelSize, dye.texelSizeX, dye.texelSizeY);
      }
      gl.uniform1i(advectionProg.uniforms.uVelocity, velocity.read.attach(0));
      gl.uniform1i(advectionProg.uniforms.uSource, dye.read.attach(1));
      gl.uniform1f(
        advectionProg.uniforms.dissipation,
        darkTarget > 0.5 ? DARK_DYE_DISSIPATION : DYE_DISSIPATION
      );
      blit(dye.write);
      dye.swap();
    };

    const renderToScreen = (dt) => {
      if (!dye || !velocity) return;
      darkCurrent += (darkTarget - darkCurrent) * Math.min(1.0, dt * 6.0);
      if (reducedMotion) darkCurrent = darkTarget;

      gl.useProgram(displayProg.program);
      gl.uniform1i(displayProg.uniforms.uDye, dye.read.attach(0));
      gl.uniform1i(displayProg.uniforms.uVelocity, velocity.read.attach(1));
      gl.uniform1f(displayProg.uniforms.uTime, elapsed);
      gl.uniform1f(displayProg.uniforms.uDark, darkCurrent);
      blit(null);
    };

    const startLoop = () => {
      if (destroyed || rafId || document.hidden || reducedMotion) return;
      lastFrameTime = performance.now();
      rafId = requestAnimationFrame(loop);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    function loop(now) {
      rafId = 0;
      if (destroyed || document.hidden || reducedMotion) return;

      const dt = Math.min(Math.max((now - lastFrameTime) * 0.001, 0.001), 1 / 60);
      lastFrameTime = now;
      elapsed += dt;

      if (pointer.moved) {
        const dx = pointer.x - pointer.prevX;
        const dy = pointer.y - pointer.prevY;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.0005) {
          const steps = Math.max(1, Math.min(12, Math.ceil(dist / 0.008)));
          const fx = dx * SPLAT_FORCE;
          const fy = dy * SPLAT_FORCE;
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const ix = pointer.prevX + dx * t;
            const iy = pointer.prevY + dy * t;
            pointer.phase += 0.14;
            splat(ix, iy, fx / steps, fy / steps, getIridescentDye(pointer.phase));
          }
          pointer.prevX = pointer.x;
          pointer.prevY = pointer.y;
        }
        pointer.moved = false;
      } else {
        // Very slow ambient motion when idle
        const ax = 0.5 + 0.28 * Math.sin(elapsed * 0.27);
        const ay = 0.5 + 0.24 * Math.cos(elapsed * 0.21);
        const adx = Math.cos(elapsed * 0.35) * 45.0;
        const ady = Math.sin(elapsed * 0.29) * 45.0;
        const ambientColor =
          darkTarget > 0.5
            ? { r: 0.008, g: 0.009, b: 0.006 }
            : { r: 0.015, g: 0.018, b: 0.012 };
        splat(ax, ay, adx, ady, ambientColor);
      }

      stepSimulation(dt);
      renderToScreen(dt);
      rafId = requestAnimationFrame(loop);
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const themeObserver = new MutationObserver(() => {
      darkTarget = document.documentElement.getAttribute('data-theme') === 'dark' ? 1 : 0;
      if (reducedMotion || !rafId) {
        darkCurrent = darkTarget;
        renderToScreen(0);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    const onMotionChange = () => {
      reducedMotion = Boolean(mediaQuery?.matches);
      if (reducedMotion) {
        stopLoop();
        renderToScreen(0);
      } else {
        startLoop();
      }
    };
    mediaQuery?.addEventListener?.('change', onMotionChange);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncCanvasSize(false);
            if (reducedMotion) renderToScreen(0);
          })
        : null;
    resizeObserver?.observe(canvas);

    const onWindowResize = () => {
      syncCanvasSize(false);
      if (reducedMotion) renderToScreen(0);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('resize', onWindowResize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    // Unconditionally size canvas from clientWidth/clientHeight, build FBOs, and draw frame 0 immediately
    syncCanvasSize(true);

    if (reducedMotion) {
      splat(0.35, 0.55, 120, 60, { r: 0.18, g: 0.25, b: 0.12 });
      splat(0.68, 0.42, -110, 75, { r: 0.12, g: 0.22, b: 0.20 });
      stepSimulation(1 / 60);
      renderToScreen(0);
    } else {
      // Paint theme base immediately on frame 0 so the screen is never black
      renderToScreen(0);
      if (window.__axinixIntroDone || !document.getElementById('hero-primary-heading')) {
        startLoop();
      } else {
        const onIntroComplete = () => {
          if (!destroyed) startLoop();
        };
        window.addEventListener('axinix:intro-complete', onIntroComplete, { once: true });
      }
    }

    return () => {
      destroyed = true;
      stopLoop();
      resizeObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      themeObserver.disconnect();
      mediaQuery?.removeEventListener?.('change', onMotionChange);
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      destroyFramebuffers();
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      shaders.forEach((s) => s && gl.deleteShader(s));
      programs.forEach((p) => p && gl.deleteProgram(p.program));
    };
  }, []);

  if (fallbackMode) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          backgroundColor: 'var(--surface-canvas)',
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0 block"
      style={{ backgroundColor: 'var(--surface-canvas)' }}
    />
  );
}

export default LiquidShaderBackground;
