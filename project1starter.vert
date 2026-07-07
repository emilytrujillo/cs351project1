// Uniform matrices
uniform mat4 u_Model;
uniform mat4 u_World;
uniform mat4 u_Camera;

// Attributes for positions and color
attribute vec3 a_Position;
attribute vec3 a_Color;

// Varying to send color to the fragment shader
varying vec3 v_Color;

void main() {
    gl_Position = u_Camera * u_World * u_Model * vec4(a_Position, 1.0);
    v_Color = a_Color;
}