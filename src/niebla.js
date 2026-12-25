// (3.3.85) Niebla volumétrica (aproximada, sin pasadas extra): la niebla de distancia de siempre, pero
//  · una capa de bruma pegada al suelo, cuya densidad cae con la altura, integrada a lo largo del rayo de vista: los
//    valles, vegas y embalses quedan entre bruma; desde un alto o volando por encima se ve más limpio. Al amanecer y
//    con lluvia es más espesa;
//  · iluminada por el sol: mirando hacia él la bruma se aclara y toma su color (dispersión hacia delante), sobre todo
//    al amanecer y al atardecer.
// Se cambian las piezas de niebla de three.js para todos los materiales a la vez; los parámetros son objetos compartidos
// (los uniformes de cada material se copian, pero un objeto {x,y,z} se copia por referencia), así basta tocarlos aquí.
// Un material propio sin estos uniformes los lee a cero y se queda con la niebla de siempre.
import * as THREE from 'three';

export const NIEBLA = { p: { x: 0, y: 60, z: 0, w: 0 }, sun: { x: 0, y: 1, z: 0 }, sunC: { x: 0, y: 0, z: 0 } };

const C = THREE.ShaderChunk;
C.fog_pars_vertex = `
#ifdef USE_FOG
	varying float vFogDepth; varying vec3 vFogW;
#endif`;
C.fog_vertex = `
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vFogW = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz ); // posición en el mundo
#endif`;
C.fog_pars_fragment = `
#ifdef USE_FOG
	uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW;
	uniform vec4 nieblaP; uniform vec3 nieblaSun; uniform vec3 nieblaSunC;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear; uniform float fogFar;
	#endif
#endif`;
C.fog_fragment = `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	vec3 fogC = fogColor;
	if ( nieblaP.w > 0.0 ) {
		// bruma a ras de suelo: densidad que cae con la altura (exponencial), integrada a lo largo del rayo de vista
		vec3 fd = vFogW - cameraPosition; float fl = length( fd ), b = 1.0 / nieblaP.y;
		float hc = cameraPosition.y - nieblaP.x, dy = fd.y * b;
		float along = abs( dy ) > 0.001 ? ( 1.0 - exp( - dy ) ) / dy : 1.0;
		float od = nieblaP.w * 1e-4 * exp( - max( hc, 0.0 ) * b ) * along * fl; // (max: la cámara del reflejo va bajo el agua)
		fogFactor = 1.0 - ( 1.0 - fogFactor ) * exp( - min( od, 8.0 ) );
		float sa = max( dot( fd / max( fl, 0.001 ), nieblaSun ), 0.0 );
		fogC += nieblaSunC * ( pow( sa, 8.0 ) * 0.8 + pow( sa, 2.0 ) * 0.2 ) * nieblaP.z;
	}
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
#endif`;

// los uniformes, en todos los materiales de three.js que tienen niebla (antes de que se compile ninguno)
for (const k in THREE.ShaderLib) {
	const u = THREE.ShaderLib[k].uniforms; if (!u?.fogColor) continue;
	u.nieblaP = { value: NIEBLA.p }; u.nieblaSun = { value: NIEBLA.sun }; u.nieblaSunC = { value: NIEBLA.sunC };
}

const _d = new THREE.Vector3();
// cada fotograma: suelo de referencia bajo la cámara, el sol y cuánto brilla la bruma hacia él
export function nieblaFrame({ on, groundY, sun, low, wet = 0, inside = false }) {
	const P = NIEBLA.p; if (!on) { P.w = 0; return; }
	// referencia: el suelo bajo la cámara; la bruma tiene ~30 m de espesor (más al amanecer y con lluvia)
	P.x = groundY - 2; P.y = 28 + 25 * low;
	P.w = 1.8 + 7 * low * low + 6 * wet; // densidad a ras de suelo (×1e-4 por metro): de día, apenas; al alba y con lluvia, bruma
	_d.copy(sun.position).sub(sun.target.position).normalize(); NIEBLA.sun.x = _d.x; NIEBLA.sun.y = _d.y; NIEBLA.sun.z = _d.z;
	const k = sun.intensity / 2.35, c = sun.color; // con el sol bajo, la bruma brilla más hacia él
	P.z = 0.35 + 0.65 * low;
	NIEBLA.sunC.x = c.r * k * 0.55; NIEBLA.sunC.y = c.g * k * 0.5; NIEBLA.sunC.z = c.b * k * 0.4;
}
