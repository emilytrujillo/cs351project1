// Last edited by Dietrich Geisler 2026

const VSHADER_SOURCE = 'project1starter.vert'
const FSHADER_SOURCE = 'project1starter.frag'

// Global reference to the webGL context and the canvas
let g_canvas;
let gl;

// Global to keep track of the time of the _previous_ frame
let g_lastFrameMS = 0;

// Globals to track if the given list of keys are pressed
let g_keysPressed = {};
const KEYS_TO_TRACK = ['w', 'a', 's', 'd', 'r', 'f'];

// Object information
let g_objMesh;

// GLSL uniform references
let g_uModel_ref;
let g_uWorld_ref;
let g_uCamera_ref;

// Usual Matrices
let g_modelMatrix;
let g_worldMatrix;

// Current axis of object rotation
let g_rotationAxis;

// Keep track of the camera position, always looking at the model
let g_cameraDistance;
let g_cameraAngle;
let g_cameraHeight;

// Grid definitions
let g_gridMesh;

// The size in bytes of a floating point
const FLOAT_SIZE = 4;

/**
 * Called when the program starts
 */
function main() {
    // Keep track of time each frame by starting with our current time
    g_lastFrameMS = Date.now();

    g_canvas = document.getElementById('canvas');

    // Get the rendering context for WebGL
    gl = getWebGLContext(g_canvas, true);
    if (!gl) {
        console.error('Failed to get the rendering context for WebGL');
        return;
    }

    // Setup our reactions from keys
    setupKeyBinds();

    // We will call this at the end of most main functions from now on
    loadGLSLFiles();
}

/*
 * Helper function to load GLSL files for compiling in sequence
 */
async function loadGLSLFiles() {
    g_vshader = await fetch(VSHADER_SOURCE, {cache: 'no-store'}).then(response => response.text()).then((x) => x);
    g_fshader = await fetch(FSHADER_SOURCE, {cache: 'no-store'}).then(response => response.text()).then((x) => x);

    // Load shaders before starting to render
    loadOBJFiles();
}

/*
 * Helper function to load OBJ files in sequence
 * For much larger files, you may are welcome to make this more parallel
 * I made everything sequential for this class to make the logic easier to follow
 */
async function loadOBJFiles() {
    // open our OBJ file(s)
    data = await fetch('./resources/teapot.obj').then(response => response.text()).then((x) => x)
    g_objMesh = [];

    // Read the obj mesh
    readObjFile(data, g_objMesh);

    // Start our first frame
    startRendering();
}

/*
 * Helper function to do all of the setup for rendering
 */
function startRendering() {
    // Initialize GPU's vertex and fragment shaders programs
    if (!initShaders(gl, g_vshader, g_fshader)) {
        console.error('Failed to initialize shaders');
        return;
    }

    // build a grid model with colors
    [g_gridMesh, g_gridColors] = buildGridAttributes(1, 1, [0, 1, 0]);

    objColors = buildColorAttributes(g_objMesh.length / 3);

    // Send our data to the GPU
    let data = g_objMesh.concat(g_gridMesh).concat(objColors).concat(g_gridColors);
    if (!initVBO(new Float32Array(data))) {
        return;
    }

    // Communicate our data layout to the GPU
    if (!setupVec(3, 'a_Position', 0, 0)) {
        return;
    }
    if (!setupVec(3, 'a_Color', 0, (g_objMesh.length + g_gridMesh.length) * FLOAT_SIZE)) {
        return;
    }

    // Get references to GLSL uniforms
    g_uModel_ref = gl.getUniformLocation(gl.program, 'u_Model');
    g_uWorld_ref = gl.getUniformLocation(gl.program, 'u_World');
    g_uCamera_ref = gl.getUniformLocation(gl.program, 'u_Camera');

    // Setup our model positioning
    g_modelMatrix = new Matrix4().scale(.01, .01, .01);

    // Place our model in the world
    g_worldMatrix = new Matrix4();

    // Place the camera up a bit
    g_cameraDistance = 0.5;
    g_cameraHeight = 0.1;
    g_cameraAngle = 0.0;

    // Enable culling and depth
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);

    // Setup for ticks
    g_rotationAxis = [0, 0, 0];

    // Make sure we have a defined rotation
    updateRotation();

    tick();
}

// Animation constants
const ROTATION_SPEED = 0.05;
const CAMERA_SPEED = .003;
const CAMERA_ROTATION_SPEED = .1;

/**
 * Function to apply all the logic for a single frame tick
 */
function tick() {
    // Calculate time since the last frame
    let currentTime = Date.now();
    let deltaMS = currentTime - g_lastFrameMS;
    g_lastFrameMS = currentTime;

    // Rotate around the given axis each frame
    angle = ROTATION_SPEED * deltaMS;
    g_modelMatrix.rotate(angle, ...g_rotationAxis);

    // Move the camera based on user input
    // NOTE: when you add projection, you _may_ want to invert some of these
    if (g_keysPressed['r']) {
        g_cameraHeight -= CAMERA_SPEED * deltaMS;
    }
    if (g_keysPressed['f']) {
        g_cameraHeight += CAMERA_SPEED * deltaMS;
    }
    if (g_keysPressed['a']) {
        g_cameraAngle += CAMERA_ROTATION_SPEED * deltaMS;
    }
    if (g_keysPressed['d']) {
        g_cameraAngle -= CAMERA_ROTATION_SPEED * deltaMS;
    }
    if (g_keysPressed['w']) {
        // note that moving "forward" means "towards the model"
        g_cameraDistance -= CAMERA_SPEED * deltaMS;
        // we don't want to hit a distance of 0
        g_cameraDistance = Math.max(g_cameraDistance, 0.1);
    }
    if (g_keysPressed['s']) {
        g_cameraDistance += CAMERA_SPEED * deltaMS;
    }

    draw();

    // Call tick next frame
    requestAnimationFrame(tick, g_canvas);
}

/** 
 * Draw all objects to the screen for the current frame
 */
function draw() {
    // Clear the canvas for drawing
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Update the camera matrix each frame based on camera values
    // Note that everything will (usually) use the same camera matrix
    // So we can just put all that here
    let cameraMatrix = calculateCameraMatrix();
    gl.uniformMatrix4fv(g_uCamera_ref, false, cameraMatrix.elements);

    // Update model transformations
    gl.uniformMatrix4fv(g_uModel_ref, false, g_modelMatrix.elements);
    gl.uniformMatrix4fv(g_uWorld_ref, false, g_worldMatrix.elements);

    // Draw our mesh
    gl.drawArrays(gl.TRIANGLES, 0, g_objMesh.length / 3);

    // Draw the grid at the origin, translated down just a bit
    gl.uniformMatrix4fv(g_uModel_ref, false, new Matrix4().elements);
    gl.uniformMatrix4fv(g_uWorld_ref, false, new Matrix4().translate(0, -0.5, 0.0).elements);

    // Draw the grid
    // Note the use of gl.LINES that makes, well, lines rather than triangles
    // This is also why the grid can be stored as sets of 2-vertices
    gl.drawArrays(gl.LINES, g_objMesh.length / 3, g_gridMesh.length / 3);
}

/**
 * Helper function to split out the camera math
 * You may want to modify this to have a free-moving camera
 */
function calculateCameraMatrix() {
    // Calculate the camera position from our angle and height
    // we get to use a bit of clever 2D rotation math
    // note that we can only do this because we're "fixing" our plane of motion
    // for a free-moving camera, we may want to define "forward" as a vector
    camX = Math.sin(Math.PI * g_cameraAngle / 180);
    camY = g_cameraHeight;
    camZ = Math.cos(Math.PI * g_cameraAngle / 180);

    // Calculate the camera position based on distance
    let cameraPosition = new Vector3([camX, camY, camZ]);
    cameraPosition.normalize();
    cameraPosition = cameraPosition.scaled(g_cameraDistance);

    // Look at the center of the world from our current distance
    return new Matrix4().setLookAt(
        cameraPosition,
        new Vector3([0, 0, 0]),
        new Vector3([0, 1, 0])
    );
}

// Button event to change which rotation is selected
function updateRotation() {
    let rotateX = document.getElementById('rotateX');
    let rotateY = document.getElementById('rotateY');
    let rotateZ = document.getElementById('rotateZ');

    g_rotationAxis[0] = Number(rotateX.checked);
    g_rotationAxis[1] = Number(rotateY.checked);
    g_rotationAxis[2] = Number(rotateZ.checked);
}

/**
 * Helper function to setup key binding logic
 */
function setupKeyBinds() {
    // Setup the dictionary of keys we're tracking
    KEYS_TO_TRACK.forEach(key => {
        g_keysPressed[key] = false;
    });

    // Set key flag to true when key starts being pressed
    document.addEventListener('keydown', function (event) {
        KEYS_TO_TRACK.forEach(key => {
            if (event.key == key) {
                g_keysPressed[key] = true;
            }
        });
    })

    // Set key flag to false when key starts being pressed
    document.addEventListener('keyup', function (event) {
        KEYS_TO_TRACK.forEach(key => {
            if (event.key == key) {
                g_keysPressed[key] = false;
            }
        });
    })
}

// Grid constants

// How far in the X and Z directions the grid should extend
// Recall that the camera "rests" on the X/Z plane, since Z is "out" from the camera
const GRID_X_RANGE = 1000;
const GRID_Z_RANGE = 1000;

/*
 * Helper to build a grid mesh and colors
 * Returns these results as a pair of arrays
 * Each vertex in the mesh is constructed with an associated grid_color
 */
function buildGridAttributes(grid_row_spacing, grid_column_spacing, grid_color) {
    let mesh = [];
    let colors = [];

    // Construct the rows
    for (let x = -GRID_X_RANGE; x < GRID_X_RANGE; x += grid_row_spacing) {
        // two vertices for each line
        // one at -Z and one at +Z
        mesh.push(x, 0, -GRID_Z_RANGE);
        mesh.push(x, 0, GRID_Z_RANGE);
    }

    // Construct the columns extending "outward" from the camera
    for (let z = -GRID_Z_RANGE; z < GRID_Z_RANGE; z += grid_column_spacing) {
        // two vertices for each line
        // one at -Z and one at +Z
        mesh.push(-GRID_X_RANGE, 0, z);
        mesh.push(GRID_X_RANGE, 0, z);
    }

    // We need one color per vertex
    // since we have 3 components for each vertex, this is length/3
    for (let i = 0; i < mesh.length / 3; i++) {
        colors.push(grid_color[0], grid_color[1], grid_color[2]);
    }

    return [mesh, colors];
}

/**
 * Helper to construct colors to make meshes look more 3D
 * Makes every triangle a slightly different shade of blue
 * @param {int} vertexCount how many vertices to build colors for
 * @returns {Array<float>} a flat array of colors
 */
function buildColorAttributes(vertexCount) {
    let colors = [];
    for (let i = 0; i < vertexCount / 3; i++) {
        // three vertices per triangle
        for (let vert = 0; vert < 3; vert++) {
            let shade = (i * 3) / vertexCount;
            colors.push(shade, shade, 1.0);
        }
    }
    return colors;
}

/**
 * Initialize the VBO with the provided data
 * Assumes we are going to have "static" (unchanging) data
 * @param {Float32Array} data 
 * @return {Boolean} true if the VBO was setup successfully, and false otherwise
 */
function initVBO(data) {
    // get the VBO handle
    let VBOloc = gl.createBuffer();
    if (!VBOloc) {
        console.error('Failed to create the vertex buffer object');
        return false;
    }

    // Bind the VBO to the GPU array and copy `data` into that VBO
    gl.bindBuffer(gl.ARRAY_BUFFER, VBOloc);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

    return true;
}

/**
 * Specifies properties of the given attribute on the GPU
 * @param {Number} length : the length of the vector (e.g. 3 for a Vector3);
 * @param {String} name : the name of the attribute in GLSL
 * @param {Number} stride : the stride in bytes
 * @param {Number} offset : the offset in bytes
 * @return {Boolean} true if the attribute was setup successfully, and false otherwise
 */
function setupVec(length, name, stride, offset) {
    // Get the attribute by name
    let attributeID = gl.getAttribLocation(gl.program, `${name}`);
    if (attributeID < 0) {
        console.error(`Failed to get the storage location of ${name}`);
        return false;
    }

    // Set how the GPU fills the a_Position letiable with data from the GPU 
    gl.vertexAttribPointer(attributeID, length, gl.FLOAT, false, stride, offset);
    gl.enableVertexAttribArray(attributeID);

    return true;
}