precision highp float;
varying vec3 v_Color;
void main() {
    // Just read the color in directly
    gl_FragColor = vec4(v_Color, 1.0);
}